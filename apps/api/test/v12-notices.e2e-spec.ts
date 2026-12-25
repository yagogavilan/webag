import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import sharp from 'sharp';
import { vi } from 'vitest';
import { PushTransport } from '../src/modules/notifications/index.js';
import { NoticeDispatchService } from '../src/modules/notices/index.js';
import { DataExportService } from '../src/modules/privacy/data-export.service.js';
import { RetentionService } from '../src/modules/privacy/retention.service.js';
import { auditLog, mediaAssets, storeFollows, storeMembers, storeNoticeRecipients, storeNotices, userRoles } from '../src/platform/database/schema.js';
import { bearer, createTestApp, uniqueTag, type TestContext } from './helpers/app.js';
import { isolatedPoint, makeStore, northOf } from './helpers/discovery.js';
import { useParam } from './helpers/fees.js';
import { createAdmin, createCustomer, ensureCity, ensureLegalDocs, memoryStorage, uploadFile, type RegisteredUser, type TestAdmin } from './helpers/fixtures.js';

/** v1.2 leva B (WB-413 a 419): opt-in por loja, lista do lojista, limites do admin, envio de push e moderação. */
describe('v1.2: novidades das lojas', () => {
  let ctx: TestContext;
  let superAdmin: TestAdmin;
  let ops: TestAdmin;
  let support: TestAdmin;
  let finance: TestAdmin;
  let dispatcher: NoticeDispatchService;
  let push: PushTransport;

  beforeAll(async () => {
    ctx = await createTestApp();
    await ensureLegalDocs(ctx);
    await ensureCity(ctx, 'Francisco Morato');
    [superAdmin, ops, support, finance] = [await createAdmin(ctx, 'super_admin'), await createAdmin(ctx, 'operations'), await createAdmin(ctx, 'support'), await createAdmin(ctx, 'finance')];
    dispatcher = ctx.app.get(NoticeDispatchService);
    push = ctx.app.get(PushTransport);
    await useParam(ctx, 'aviso_loja_janela', '00:00-23:59'); // os testes não dependem do relógio; o agendamento tem caso próprio
  });
  afterAll(async () => {
    await useParam(ctx, 'aviso_loja_janela', '09:00-20:00');
    await useParam(ctx, 'aviso_cliente_max_dia', 3);
    await ctx.close();
  });

  const auth = (who: { accessToken: string }) => bearer(who.accessToken);

  interface Shop {
    id: string;
    name: string;
    owner: RegisteredUser;
    productIds: string[];
  }
  async function shop(): Promise<Shop> {
    const name = `Loja Aviso ${uniqueTag(6)}`;
    const store = await makeStore(ctx, { name, at: await northOf(ctx, isolatedPoint(), 500), products: [{ name: 'Blusa', priceCents: 5_000, stock: 5 }] });
    return { id: store.id, name, owner: store.owner, productIds: store.productIds };
  }
  const setLimits = (s: Shop, body: Record<string, unknown>, who: TestAdmin = superAdmin) => ctx.http.patch(`/v1/admin/store-notices/stores/${s.id}`).set(auth(who)).send(body);
  const publish = (s: Shop, body: Record<string, unknown> = {}, key: string = randomUUID()) =>
    ctx.http.post(`/v1/stores/${s.id}/notices`).set({ ...auth(s.owner), 'Idempotency-Key': key }).send({ text: 'Chegou coleção nova!', channel: 'push', acceptOfferTerms: true, ...body });
  const quota = async (s: Shop) => (await ctx.http.get(`/v1/stores/${s.id}/notice-quota`).set(auth(s.owner)).expect(200)).body;
  const follow = (user: RegisteredUser, s: Shop, acceptedTextVersion = '1') => ctx.http.put(`/v1/me/stores/${s.id}/follow`).set(auth(user)).send({ acceptedTextVersion });
  const token = () => `ExponentPushToken[${uniqueTag(20)}]`;
  async function follower(s: Shop, withDevice = true): Promise<RegisteredUser & { token: string }> {
    const user = await createCustomer(ctx);
    await follow(user, s).expect(200);
    const device = token();
    if (withDevice) await ctx.http.put('/v1/me/push-devices').set(auth(user)).send({ token: device, platform: 'android' }).expect(204);
    return { ...user, token: device };
  }
  const pushesTo = (device: string) => push.sent.filter((m) => m.to === device);
  const pageOf = async (s: Shop) => (await ctx.http.get(`/v1/browse/stores/${s.id}/notices`).expect(200)).body.data as { id: string; text: string }[];

  it('loja nova nasce com o envio desligado: publica só na página, com aceite no 1º aviso; só o dono', async () => {
    const s = await shop();
    expect(await quota(s)).toMatchObject({ state: 'disabled', offerTermsAccepted: false, followers: 0, day: { used: 0, limit: 1 }, week: { limit: 2 }, month: { limit: 8 } });
    expect((await publish(s).expect(409)).body.code).toBe('NOTICE_PUSH_DISABLED');
    expect((await publish(s, { channel: 'page', acceptOfferTerms: false }).expect(422)).body.code).toBe('OFFER_TERMS_REQUIRED');
    const created = (await publish(s, { channel: 'page' }).expect(201)).body;
    expect(created).toMatchObject({ status: 'page_only', recipients: 0 });
    expect((await pageOf(s)).map((n) => n.id)).toEqual([created.id]);
    await publish(s, { channel: 'page', acceptOfferTerms: false }).expect(201); // o aceite vale uma vez

    for (const text of ['', 'x'.repeat(121), 'veja em www.loja.com', 'ligue 11 98888-7777']) {
      const bad = await publish(s, { channel: 'page', text }).expect(400);
      expect(bad.body.errors[0].field).toBe('text');
    }
    const staff = await createCustomer(ctx);
    await ctx.db.insert(userRoles).values({ userId: staff.userId, role: 'merchant' }).onConflictDoNothing();
    await ctx.db.insert(storeMembers).values({ storeId: s.id, userId: staff.userId, role: 'staff', permissions: ['orders', 'catalog'] });
    const other = await shop();
    for (const path of ['notice-quota', 'followers', 'notices']) {
      await ctx.http.get(`/v1/stores/${s.id}/${path}`).set(auth(staff)).expect(403);
      await ctx.http.get(`/v1/stores/${s.id}/${path}`).set(auth(other.owner)).expect(404);
      await ctx.http.get(`/v1/stores/${s.id}/${path}`).expect(401);
    }
  });

  it('só o super admin liga e muda limites; operação vê; ordem dia <= semana <= mês; tudo auditado', async () => {
    const s = await shop();
    await ctx.http.get('/v1/admin/store-notices/stores').set(auth(support)).expect(403);
    await ctx.http.get('/v1/admin/store-notices/stores').set(auth(finance)).expect(403);
    const listed = (await ctx.http.get('/v1/admin/store-notices/stores?limit=50').set(auth(ops)).expect(200)).body;
    expect(listed.totalStores).toBeGreaterThan(0);
    await setLimits(s, { enabled: true }, ops).expect(403);
    expect((await setLimits(s, { perDay: 3 }).expect(400)).body.errors[0].field).toBe('perDay');
    expect((await setLimits(s, { perMonth: 1 }).expect(400)).body.errors[0].field).toBe('perWeek');
    await setLimits(s, { perDay: -1 }).expect(400);
    await setLimits(s, { perDay: 1.5 }).expect(400);
    const detail = (await setLimits(s, { enabled: true, perDay: 2, perWeek: 3 }).expect(200)).body;
    expect(detail).toMatchObject({ enabled: true, perDay: 2, perWeek: 3, perMonth: 8, state: 'available', clientCaps: { perDay: 3, perWeek: 10 } });
    expect(detail.changes[0]).toMatchObject({ before: { enabled: false, perDay: 1, perWeek: 2 }, after: { enabled: true, perDay: 2, perWeek: 3 }, actorName: 'Admin super_admin' });
    expect((await ctx.db.select().from(auditLog).where(and(eq(auditLog.action, 'store_notice_limits.update'), eq(auditLog.targetId, s.id))))).toHaveLength(1);
    await setLimits(s, { enabled: true }).expect(200); // sem mudança, sem linha nova
    expect((await ctx.db.select().from(auditLog).where(and(eq(auditLog.action, 'store_notice_limits.update'), eq(auditLog.targetId, s.id))))).toHaveLength(1);

    // Mudar o padrão não altera as lojas atuais; vale para as próximas.
    const before = await shop();
    await ctx.http.put('/v1/admin/store-notices/defaults').set(auth(ops)).send({ perDay: 2, perWeek: 4, perMonth: 9 }).expect(403);
    await ctx.http.put('/v1/admin/store-notices/defaults').set(auth(superAdmin)).send({ perDay: 5, perWeek: 4, perMonth: 9 }).expect(400);
    await ctx.http.put('/v1/admin/store-notices/defaults').set(auth(superAdmin)).send({ perDay: 2, perWeek: 4, perMonth: 9 }).expect(200);
    expect(await quota(before)).toMatchObject({ day: { limit: 1 }, month: { limit: 8 } });
    expect(await quota(await shop())).toMatchObject({ state: 'disabled', day: { limit: 2 }, month: { limit: 9 } });
    const defaults = (await ctx.http.put('/v1/admin/store-notices/defaults').set(auth(superAdmin)).send({ perDay: 1, perWeek: 2, perMonth: 8 }).expect(200)).body;
    expect(defaults).toMatchObject({ perDay: 1, enabled: false });
    expect(defaults.changes.length).toBeGreaterThanOrEqual(2);
  });

  it('opt-in por loja com o texto do consentimento; o dono vê só primeiro nome e bairro; favoritar não ativa', async () => {
    const s = await shop();
    const withAddress = await createCustomer(ctx);
    await ctx.http.post('/v1/me/addresses').set(auth(withAddress)).send({ cep: '07900-100', street: 'Rua das Flores', number: '10', neighborhood: 'Jardim Alegria', city: 'Francisco Morato', state: 'SP', lat: -23.28, lng: -46.74 }).expect(201);
    const state = (await ctx.http.get(`/v1/me/stores/${s.id}/follow`).set(auth(withAddress)).expect(200)).body;
    expect(state).toMatchObject({ following: false, consentVersion: '1' });
    expect(state.consentText).toContain('primeiro nome e seu bairro');
    await ctx.http.put(`/v1/me/favorites/stores/${s.id}`).set(auth(withAddress)).expect(204);
    expect((await quota(s)).followers).toBe(0);
    expect((await follow(withAddress, s, '0').expect(409)).body.code).toBe('CONSENT_OUTDATED');
    await ctx.http.put(`/v1/me/stores/${s.id}/follow`).set(auth(withAddress)).send({}).expect(400);
    await ctx.http.put(`/v1/me/stores/${randomUUID()}/follow`).set(auth(withAddress)).send({ acceptedTextVersion: '1' }).expect(404);
    const first = (await follow(withAddress, s).expect(200)).body;
    expect((await follow(withAddress, s).expect(200)).body.followedAt).toBe(first.followedAt); // repetir não muda a data
    const without = await follower(s, false);

    const listed = (await ctx.http.get(`/v1/stores/${s.id}/followers?limit=1`).set(auth(s.owner)).expect(200)).body;
    const second = (await ctx.http.get(`/v1/stores/${s.id}/followers?limit=1&cursor=${listed.nextCursor}`).set(auth(s.owner)).expect(200)).body;
    const all = [...listed.data, ...second.data];
    expect(listed.total).toBe(2);
    expect(all.sort((a, b) => String(a.neighborhood).localeCompare(String(b.neighborhood)))).toEqual([{ firstName: 'Maria', neighborhood: 'Jardim Alegria' }, { firstName: 'Maria', neighborhood: null }]);
    const raw = JSON.stringify([listed, second]) + Buffer.from(String(listed.nextCursor), 'base64url').toString();
    for (const secret of [withAddress.userId, without.userId, withAddress.email, 'Rua das Flores', '98888', 'Teste']) expect(raw).not.toContain(secret);

    const mine = (await ctx.http.get('/v1/me/follows').set(auth(withAddress)).expect(200)).body.data;
    expect(mine).toMatchObject([{ storeId: s.id, storeName: s.name, available: true }]);
    await ctx.http.delete(`/v1/me/stores/${s.id}/follow`).set(auth(withAddress)).expect(204);
    await ctx.http.delete(`/v1/me/stores/${s.id}/follow`).set(auth(withAddress)).expect(204);
    expect((await ctx.http.get('/v1/me/follows').set(auth(withAddress)).expect(200)).body.data).toEqual([]);
    expect((await ctx.http.get(`/v1/stores/${s.id}/followers`).set(auth(s.owner)).expect(200)).body.total).toBe(1);

    // LGPD: exportação traz o consentimento; a exclusão da conta apaga as adesões.
    const exported = await ctx.app.get(DataExportService).collect(withAddress.userId);
    expect(exported.storeFollows).toMatchObject([{ store: s.name, consentVersion: '1' }]);
    await ctx.http.post('/v1/me/deletion').set(auth(without)).send({ password: without.password }).expect(200);
    await expect.poll(async () => (await ctx.db.select().from(storeFollows).where(eq(storeFollows.userId, without.userId))).length, { timeout: 10_000 }).toBe(0);
  });

  it('envia só para quem ativou, 1 envio = 1 unidade, sem repetir push; no limite é 409', async () => {
    const s = await shop();
    await setLimits(s, { enabled: true }).expect(200);
    const a = await follower(s);
    const b = await follower(s);
    const noDevice = await follower(s, false);
    const favoriteOnly = await createCustomer(ctx);
    const favoriteToken = token();
    await ctx.http.put('/v1/me/push-devices').set(auth(favoriteOnly)).send({ token: favoriteToken, platform: 'ios' }).expect(204);
    await ctx.http.put(`/v1/me/favorites/stores/${s.id}`).set(auth(favoriteOnly)).expect(204);
    const gone = await follower(s);
    await ctx.http.delete(`/v1/me/stores/${s.id}/follow`).set(auth(gone)).expect(204);

    const key = randomUUID();
    const sent = (await publish(s, { text: 'Liquidação hoje' }, key).expect(201)).body;
    expect(sent).toMatchObject({ status: 'sent', recipients: 2 });
    for (const who of [a, b]) {
      expect(pushesTo(who.token)).toEqual([expect.objectContaining({ title: s.name, body: 'Liquidação hoje', data: { type: 'store_notice', storeId: s.id, noticeId: sent.id } })]);
    }
    expect(pushesTo(favoriteToken)).toEqual([]);
    expect(pushesTo(gone.token)).toEqual([]);
    expect(await quota(s)).toMatchObject({ state: 'limit_reached', followers: 3, day: { used: 1 }, week: { used: 1 }, month: { used: 1 } });

    // Repetição da mesma chave: o mesmo aviso, nenhum push novo; reprocessar o envio também não.
    expect((await publish(s, { text: 'Liquidação hoje' }, key).expect(201)).body.id).toBe(sent.id);
    await dispatcher.sweep(new Date(Date.now() + 3_600_000));
    await dispatcher.dispatch(sent.id);
    expect(pushesTo(a.token)).toHaveLength(1);
    expect((await publish(s, { text: 'Outra' }, key).expect(409)).body.code).toBe('IDEMPOTENCY_KEY_REUSED');

    const blocked = await publish(s).expect(409);
    expect(blocked.body).toMatchObject({ code: 'NOTICE_LIMIT_REACHED', exhausted: ['day'] });
    expect(Date.parse(blocked.body.releasesAt as string)).toBeGreaterThan(Date.now());
    await publish(s, { channel: 'page' }).expect(201); // publicar na página continua e não conta
    expect((await quota(s)).day.used).toBe(1);

    // Envio interrompido (lease vencido): retoma sem repetir quem já foi marcado.
    await ctx.db.update(storeNotices).set({ status: 'sending', leaseUntil: new Date(Date.now() - 1_000) }).where(eq(storeNotices.id, sent.id));
    await dispatcher.sweep();
    expect(pushesTo(a.token)).toHaveLength(1);
    expect((await ctx.db.select().from(storeNotices).where(eq(storeNotices.id, sent.id)))[0]).toMatchObject({ status: 'sent', recipientsCount: 2 });
    expect((await ctx.db.select().from(storeNoticeRecipients).where(and(eq(storeNoticeRecipients.noticeId, sent.id), eq(storeNoticeRecipients.userId, noDevice.userId))))[0]!.status).toBe('no_device');
  });

  it('falha total do provedor não consome o limite; o aviso fica na página', async () => {
    const s = await shop();
    await setLimits(s, { enabled: true }).expect(200);
    await follower(s);
    const down = vi.spyOn(push, 'send').mockImplementation((messages) => Promise.resolve(messages.map(() => ({ ok: false, invalidToken: false }))));
    const failed = (await publish(s).expect(201)).body;
    down.mockRestore();
    expect(failed).toMatchObject({ status: 'failed', recipients: 0 });
    expect((await quota(s)).day.used).toBe(0);
    expect((await pageOf(s)).map((n) => n.id)).toEqual([failed.id]);
    expect((await publish(s).expect(201)).body).toMatchObject({ status: 'sent', recipients: 1 });
  });

  it('2 envios simultâneos para 1 vaga: só 1 passa', async () => {
    const s = await shop();
    await setLimits(s, { enabled: true }).expect(200);
    await follower(s);
    await publish(s, { channel: 'page' }).expect(201);
    const both = await Promise.all([publish(s), publish(s)]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
  });

  it('teto por cliente somando as lojas: acima dele fica só na página e não consome o limite', async () => {
    await useParam(ctx, 'aviso_cliente_max_dia', 1);
    const [one, two] = [await shop(), await shop()];
    for (const s of [one, two]) await setLimits(s, { enabled: true }).expect(200);
    const customer = await follower(one);
    await follow(customer, two).expect(200);
    expect((await publish(one).expect(201)).body).toMatchObject({ status: 'sent', recipients: 1 });
    expect((await publish(two).expect(201)).body).toMatchObject({ status: 'page_only', recipients: 0 });
    expect(pushesTo(customer.token)).toHaveLength(1);
    expect((await quota(two)).day.used).toBe(0);
    await useParam(ctx, 'aviso_cliente_max_dia', 3);
  });

  it('fora da janela agenda (cancelar devolve); na hora envia; desligado nesse meio tempo vai só para a página', async () => {
    const hourSp = new Date(Date.now() - 3 * 3_600_000).getUTCHours();
    await useParam(ctx, 'aviso_loja_janela', hourSp < 12 ? '22:00-23:00' : '01:00-02:00');
    const s = await shop();
    await setLimits(s, { enabled: true }).expect(200);
    const customer = await follower(s);

    const first = (await publish(s).expect(201)).body;
    expect(first).toMatchObject({ status: 'scheduled', recipients: 0, publishedAt: null });
    expect(Date.parse(first.scheduledFor as string)).toBeGreaterThan(Date.now());
    expect(await pageOf(s)).toEqual([]);
    expect((await quota(s)).day.used).toBe(1);
    expect((await ctx.http.post(`/v1/stores/${s.id}/notices/${first.id}/cancel`).set(auth(s.owner)).expect(200)).body.status).toBe('cancelled');
    await ctx.http.post(`/v1/stores/${s.id}/notices/${first.id}/cancel`).set(auth(s.owner)).expect(200);
    expect((await quota(s)).day.used).toBe(0);

    const second = (await publish(s).expect(201)).body;
    await dispatcher.sweep(new Date()); // ainda não venceu
    expect(pushesTo(customer.token)).toEqual([]);
    await dispatcher.sweep(new Date(Date.parse(second.scheduledFor as string) + 1_000));
    expect(pushesTo(customer.token)).toHaveLength(1);
    expect((await ctx.db.select().from(storeNotices).where(eq(storeNotices.id, second.id)))[0]).toMatchObject({ status: 'sent', recipientsCount: 1 });
    expect((await ctx.http.post(`/v1/stores/${s.id}/notices/${second.id}/cancel`).set(auth(s.owner)).expect(409)).body.code).toBe('NOTICE_NOT_CANCELLABLE');

    const t = await shop();
    await setLimits(t, { enabled: true }).expect(200);
    const listener = await follower(t);
    const third = (await publish(t).expect(201)).body;
    await setLimits(t, { enabled: false }).expect(200);
    await dispatcher.sweep(new Date(Date.parse(third.scheduledFor as string) + 1_000));
    expect(pushesTo(listener.token)).toEqual([]);
    expect((await ctx.db.select().from(storeNotices).where(eq(storeNotices.id, third.id)))[0]).toMatchObject({ status: 'page_only' });
    await useParam(ctx, 'aviso_loja_janela', '00:00-23:59');
  });

  it('imagem sem EXIF; apagar não devolve o limite; denúncia e remoção pelo admin desligam os envios', async () => {
    const s = await shop();
    await setLimits(s, { enabled: true }).expect(200);
    await follower(s);
    const photo = await sharp({ create: { width: 800, height: 800, channels: 3, background: '#336699' } }).jpeg().withExif({ IFD0: { Make: 'CameraSecreta' } }).toBuffer();
    expect((await sharp(photo).metadata()).exif).toBeDefined();
    const upload = await uploadFile(ctx, s.owner, { storeId: s.id, purpose: 'store_notice', contentType: 'image/jpeg', body: photo });
    const imageAssetId = (upload.completed!.body as { id: string }).id;
    const [asset] = await ctx.db.select().from(mediaAssets).where(eq(mediaAssets.id, imageAssetId));
    const stored = await memoryStorage(ctx).getObject('private', asset!.objectKey, { maxBytes: 10_000_000 });
    expect((await sharp(stored!).metadata()).exif).toBeUndefined();

    const sent = (await publish(s, { imageAssetId }).expect(201)).body;
    expect(Object.keys(sent.image.urls).length).toBeGreaterThan(0);
    const stranger = await shop();
    await publish(stranger, { channel: 'page', imageAssetId }).expect(404);
    expect((await ctx.http.get(`/v1/browse/notices/${sent.id}`).expect(200)).body.id).toBe(sent.id);
    await ctx.http.delete(`/v1/stores/${s.id}/notices/${sent.id}`).set(auth(s.owner)).expect(204);
    await ctx.http.delete(`/v1/stores/${s.id}/notices/${sent.id}`).set(auth(s.owner)).expect(204);
    expect((await ctx.http.get(`/v1/browse/notices/${sent.id}`).expect(410)).body.code).toBe('NOTICE_REMOVED');
    expect(await pageOf(s)).toEqual([]);
    expect((await quota(s)).day.used).toBe(1);

    await setLimits(s, { perDay: 2 }).expect(200);
    const bad = (await publish(s, { text: 'Oferta duvidosa' }).expect(201)).body;
    const reporter = await createCustomer(ctx);
    await ctx.http.post('/v1/reports').set(auth(reporter)).send({ targetType: 'store_notice', targetId: bad.id, reason: 'scam' }).expect(202);
    const queue = (await ctx.http.get('/v1/admin/content-reports?targetType=store_notice').set(auth(ops)).expect(200)).body.data as { targetId: string; excerpt: string }[];
    expect(queue).toContainEqual(expect.objectContaining({ targetId: bad.id, excerpt: 'Oferta duvidosa' }));
    const remove = (who: TestAdmin) => ctx.http.post(`/v1/admin/content-reports/store_notice/${bad.id}/remove`).set(auth(who)).send({ reasonCode: 'illegal', note: 'preço falso', disableSends: true });
    await remove(finance).expect(403);
    // DEC-162: Operação remove, mas não desliga o envio; a recusa não remove nada.
    await remove(ops).expect(403);
    expect((await ctx.http.get(`/v1/browse/notices/${bad.id}`).expect(200)).body.id).toBe(bad.id);
    expect((await remove(superAdmin).expect(200)).body).toMatchObject({ status: 'removed', reports: 1 });
    expect((await ctx.http.get(`/v1/browse/notices/${bad.id}`).expect(410)).body.code).toBe('NOTICE_REMOVED');
    expect(await quota(s)).toMatchObject({ state: 'disabled' });
    const history = (await ctx.http.get(`/v1/stores/${s.id}/notices`).set(auth(s.owner)).expect(200)).body.data;
    expect(history[0]).toMatchObject({ id: bad.id, removedBy: 'admin', removalReason: 'conteúdo ilegal: preço falso', authorName: expect.any(String) });
    expect(history).toHaveLength(2);
    const detail = (await ctx.http.get(`/v1/admin/store-notices/stores/${s.id}`).set(auth(ops)).expect(200)).body;
    expect(detail.sends).toHaveLength(2);
  });

  it('números do teste por loja: contagens sem dado de cliente, em JSON e CSV', async () => {
    const s = await shop();
    await follower(s);
    const today = new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);
    const url = `/v1/admin/reports/test-summary?from=${today}&to=${today}`;
    await ctx.http.get(url).set(auth(support)).expect(403);
    const report = (await ctx.http.get(url).set(auth(finance)).expect(200)).body;
    expect(report.data.find((r: { storeId: string }) => r.storeId === s.id)).toMatchObject({ orders: 0, followers: 1, noticesSent: 0, repeatCustomers: 0, simulatedCommission: { amount: 0 } });
    expect(report.totals.noticesSent).toBeGreaterThan(0);
    const csv = await ctx.http.get(`/v1/admin/reports/test-summary.csv?from=${today}&to=${today}`).set(auth(ops)).expect(200);
    expect(csv.text).toContain(s.name);
    expect(csv.text).toContain('TOTAL');
  });

  it('SEC-243: a retenção apaga o registro de quem recebeu depois do prazo e mantém o recente e o aviso ainda na fila', async () => {
    const s = await shop();
    const DAY = 86_400_000;
    const [old, recent, neverSent] = [await follower(s, false), await follower(s, false), await follower(s, false)];
    const notice = async (status: 'sent' | 'scheduled', ageDays: number) => {
      const at = new Date(Date.now() - ageDays * DAY);
      const [row] = await ctx.db.insert(storeNotices).values({ storeId: s.id, authorUserId: s.owner.userId, text: `Retenção ${status} ${ageDays}`, status, createdAt: at, sentAt: status === 'sent' ? at : null, scheduledFor: status === 'scheduled' ? new Date(Date.now() + 365 * DAY) : null }).returning();
      return row!.id;
    };
    const [oldNotice, recentNotice, queued] = [await notice('sent', 31), await notice('sent', 6), await notice('scheduled', 40)];
    await ctx.db.insert(storeNoticeRecipients).values([
      { noticeId: oldNotice, userId: old.userId, status: 'sent', sentAt: new Date(Date.now() - 31 * DAY) },
      { noticeId: oldNotice, userId: neverSent.userId, status: 'no_device' },
      { noticeId: recentNotice, userId: recent.userId, status: 'sent', sentAt: new Date(Date.now() - 6 * DAY) },
      { noticeId: queued, userId: old.userId, status: 'pending' },
    ]);

    const result = await ctx.app.get(RetentionService).run();
    expect(result.errors).toEqual([]);
    expect(result.counts.storeNoticeRecipients).toBeGreaterThanOrEqual(2);
    const left = async (noticeId: string) => (await ctx.db.select().from(storeNoticeRecipients).where(eq(storeNoticeRecipients.noticeId, noticeId))).length;
    expect([await left(oldNotice), await left(recentNotice), await left(queued)]).toEqual([0, 1, 1]);
    await ctx.db.update(storeNotices).set({ status: 'cancelled' }).where(eq(storeNotices.id, queued));
  });
});
