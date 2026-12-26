import { createHash, randomUUID } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { auditLog, featureFlags, orderEvents, orders, paymentAlerts, sessions, testGuests, users } from '../src/platform/database/schema.js';
import { bearer, createTestApp, STRONG_PASSWORD, totpAt, uniqueTag, type TestContext } from './helpers/app.js';
import { isolatedPoint, makeStore, northOf, variantOf, type TestStoreOptions } from './helpers/discovery.js';
import { acceptedCustomer, createAdmin, createCustomer, createMerchant, createStoreViaApi, ensureCity, ensureLegalDocs, type RegisteredUser, type TestAdmin } from './helpers/fixtures.js';
import { addToCart, cartView, customerAt, orderRow, type Shop } from './helpers/orders.js';

/** Correções do Security na leva A da v1.2 (threat model §21, DEC-159): SEC-234, 235, 236, 238 e 240. O SEC-237 está em `v12-payment-confirmation`. */
describe('v1.2: correções de segurança do modo direto', () => {
  let ctx: TestContext;
  let superAdmin: TestAdmin;
  let ops: TestAdmin;
  let support: TestAdmin;

  beforeAll(async () => {
    ctx = await createTestApp();
    await ensureLegalDocs(ctx);
    await ensureCity(ctx, 'Francisco Morato');
    [superAdmin, ops, support] = [await createAdmin(ctx, 'super_admin'), await createAdmin(ctx, 'operations'), await createAdmin(ctx, 'support')];
    await setFlag('pagamento_no_app', false);
  });
  afterAll(async () => {
    await setFlag('pagamento_no_app', true, true);
    await setFlag('teste_fechado', false);
    await ctx.close();
  });

  const auth = (who: { accessToken: string }) => bearer(who.accessToken);
  const setFlag = (key: string, enabled: boolean, confirm = false) => ctx.http.put(`/v1/admin/feature-flags/${key}`).set(auth(superAdmin)).send({ enabled, reason: 'teste automatizado', ...(confirm ? { confirm } : {}) }).expect(200);

  async function directShop(options: Partial<TestStoreOptions> = {}): Promise<Shop & { owner: RegisteredUser }> {
    const origin = isolatedPoint();
    const store = await makeStore(ctx, { name: `Loja Segura ${uniqueTag(6)}`, at: await northOf(ctx, origin, 800), payment: false, pickupEnabled: true, products: [{ name: 'Pote', priceCents: 2_000, stock: 50 }], ...options });
    return { store, variants: await Promise.all(store.productIds.map((id) => variantOf(ctx, id))), origin, owner: store.owner };
  }

  async function order(user: RegisteredUser, addressId: string | undefined, headers: Record<string, string> = {}) {
    const { revision, totalCents } = await cartView(ctx, user, addressId);
    return ctx.http
      .post('/v1/orders')
      .set({ ...auth(user), 'Idempotency-Key': randomUUID(), ...headers })
      .send({ mode: addressId ? 'delivery' : 'pickup', ...(addressId ? { addressId } : {}), cartRevision: revision, expectedTotalCents: totalCents, paymentMethod: 'on_delivery' });
  }

  async function orderFrom(shop: Shop, customer: { user: RegisteredUser; addressId: string }, headers: Record<string, string> = {}) {
    await addToCart(ctx, customer.user, shop.variants[0]!, 1).expect(200);
    const res = await order(customer.user, customer.addressId, headers);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return res.body.id as string;
  }

  const storeAct = (shop: { store: { id: string }; owner: RegisteredUser }, orderId: string, action: string, body: Record<string, unknown> = {}) =>
    ctx.http.post(`/v1/stores/${shop.store.id}/orders/${orderId}/${action}`).set(auth(shop.owner)).send(body);

  const dispatch = async (shop: Shop & { owner: RegisteredUser }, orderId: string) => {
    await storeAct(shop, orderId, 'accept').expect(200);
    await storeAct(shop, orderId, 'status', { status: 'out_for_delivery' }).expect(200);
  };
  const minutesAfterDispatch = (orderId: string, minutes: number) =>
    ctx.db.update(orderEvents).set({ at: new Date(Date.now() - minutes * 60_000) }).where(and(eq(orderEvents.orderId, orderId), eq(orderEvents.toStatus, 'out_for_delivery')));
  const absent = (shop: Shop & { owner: RegisteredUser }, orderId: string) => storeAct(shop, orderId, 'cancel', { reason: 'ninguém em casa', customerAbsent: true });
  async function markAbsent(shop: Shop & { owner: RegisteredUser }, orderId: string) {
    await dispatch(shop, orderId);
    await minutesAfterDispatch(orderId, 11);
    await absent(shop, orderId).expect(200);
  }
  const alerts = async (kind: string, key: 'orderId' | 'storeId', value: string) =>
    ctx.db.select().from(paymentAlerts).where(and(eq(paymentAlerts.kind, kind), sql`${paymentAlerts.details}->>${sql.raw(`'${key}'`)} = ${value}`));

  describe('SEC-234: teste fechado com lista de convidados', () => {
    let customer0: RegisteredUser;
    beforeAll(async () => {
      customer0 = await createCustomer(ctx);
    });
    afterAll(async () => {
      await setFlag('teste_fechado', false);
    });

    const register = async (email: string, phone = '(11) 97000-0000') =>
      ctx.http.post('/v1/auth/register').send({ name: 'Convidada', email, phone, password: STRONG_PASSWORD, adultDeclaration: true, acceptedDocuments: await acceptedCustomer(ctx) });
    const uniquePhone = () => `119${String(Math.floor(Math.random() * 100_000_000)).padStart(8, '0')}`;
    const invite = (body: Record<string, unknown>, who: { accessToken: string } = ops) => ctx.http.post('/v1/admin/test-guests').set(auth(who)).send(body);

    it('a flag nasce ligada, exige motivo e só o super admin muda', async () => {
      const { FEATURE_FLAG_DEFINITIONS } = await import('../src/modules/admin/feature-flags.definitions.js');
      expect(FEATURE_FLAG_DEFINITIONS.find((f) => f.key === 'teste_fechado')?.default).toBe(true);
      await ctx.http.put('/v1/admin/feature-flags/teste_fechado').set(auth(superAdmin)).send({ enabled: true }).expect(400);
      await ctx.http.put('/v1/admin/feature-flags/teste_fechado').set(auth(ops)).send({ enabled: false, reason: 'tentativa' }).expect(403);
      await setFlag('teste_fechado', true);
      expect((await ctx.http.get('/v1/config/flags').expect(200)).body.flags.teste_fechado).toBe(true);
    });

    it('a lista é do admin (operação e super admin), sem duplicar, e a trilha guarda só o contato mascarado', async () => {
      const tag = uniqueTag(8);
      await invite({ email: `lista.${tag}@gmail.com` }, support).expect(403);
      await ctx.http.get('/v1/admin/test-guests').set(auth(support)).expect(403);
      await invite({ email: `lista.${tag}@gmail.com` }, customer0).expect(403);
      await invite({}).expect(400);
      const created = (await invite({ name: 'Ana', email: `Lista.${tag}@gmail.com`, phone: '(11) 96000-1234' }).expect(201)).body;
      expect(created).toMatchObject({ name: 'Ana', email: `lista.${tag}@gmail.com`, phone: '11960001234', claimedByUserId: null });
      expect((await invite({ email: `lista${tag}+outra@gmail.com` }).expect(409)).body.code).toBe('GUEST_ALREADY_INVITED');
      await invite({ phone: '11960001235' }).expect(400); // SEC-241: o convite vale por e-mail; celular sozinho não convida ninguém
      expect((await invite({ email: `outra.${tag}@gmail.com`, phone: '11960001234' }).expect(409)).body.code).toBe('GUEST_ALREADY_INVITED');
      const listed = (await ctx.http.get('/v1/admin/test-guests?limit=50').set(auth(ops)).expect(200)).body;
      expect(listed.data.map((g: { id: string }) => g.id)).toContain(created.id);
      const [trail] = await ctx.db.select().from(auditLog).where(and(eq(auditLog.action, 'test_guest.add'), eq(auditLog.targetId, created.id)));
      expect(JSON.stringify(trail!.after)).not.toContain(tag);
      await ctx.http.delete(`/v1/admin/test-guests/${created.id}`).set(auth(ops)).expect(204);
      await ctx.http.delete(`/v1/admin/test-guests/${created.id}`).set(auth(ops)).expect(404);
    });

    it('fora da lista não cria conta; um convite vale para UMA conta, com apelido do Gmail ou celular', async () => {
      const tag = uniqueTag(8);
      const refused = await register(`fora-${tag}@teste.webag.local`, uniquePhone());
      expect(refused.status).toBe(403);
      expect(refused.body.code).toBe('NOT_INVITED');
      expect(await ctx.db.select().from(users).where(eq(users.email, `fora-${tag}@teste.webag.local`))).toEqual([]);

      await invite({ email: `maria.${tag}@gmail.com` }).expect(201);
      const first = await register(`maria${tag}+webag@gmail.com`, uniquePhone());
      expect(first.status, JSON.stringify(first.body)).toBe(201);
      // SEC-241: cadastrar não reserva o convite; só o e-mail confirmado reserva.
      const line = async () => (await ctx.db.select().from(testGuests).where(eq(testGuests.emailKey, `maria${tag}@gmail.com`)))[0]!;
      expect((await line()).claimedByUserId).toBeNull();
      const code = ctx.mail.lastCode(`maria${tag}+webag@gmail.com`);
      await ctx.http.post('/v1/auth/email/verify').set(bearer(first.body.tokens.accessToken as string)).send({ code }).expect(204);
      expect((await line()).claimedByUserId).toBe(first.body.user.id);
      expect((await register(`m.aria${tag}@gmail.com`, uniquePhone())).body.code).toBe('NOT_INVITED');
    });

    it('só convidado faz pedido: conta antiga fora da lista é 403, entra quando é convidada e perde ao ser tirada', async () => {
      await setFlag('teste_fechado', false);
      const shop = await directShop();
      const customer = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      await setFlag('teste_fechado', true);
      await addToCart(ctx, customer.user, shop.variants[0]!, 1).expect(200);
      // O celular dos usuários de teste é comum a vários; a lista pode já ter um convite livre com ele: troca por um único.
      await ctx.db.update(users).set({ phone: uniquePhone() }).where(eq(users.id, customer.user.userId));
      const refused = await order(customer.user, customer.addressId);
      expect(refused.status).toBe(403);
      expect(refused.body.code).toBe('NOT_INVITED');
      expect(await ctx.db.select().from(orders).where(eq(orders.userId, customer.user.userId))).toEqual([]);

      const guest = (await invite({ email: customer.user.email }).expect(201)).body;
      expect((await order(customer.user, customer.addressId)).status).toBe(201);
      await ctx.http.delete(`/v1/admin/test-guests/${guest.id}`).set(auth(ops)).expect(204);
      await addToCart(ctx, customer.user, shop.variants[0]!, 1).expect(200);
      expect((await order(customer.user, customer.addressId)).body.code).toBe('NOT_INVITED');
    });
  });

  describe('SEC-235: cliente ausente', () => {
    it('só depois do tempo mínimo e nunca se o cliente disse que não recebeu', async () => {
      const shop = await directShop();
      const customer = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      const id = await orderFrom(shop, customer);
      await dispatch(shop, id);
      const early = await absent(shop, id).expect(409);
      expect(early.body.code).toBe('CUSTOMER_ABSENT_TOO_EARLY');
      expect(Date.parse(early.body.availableAt as string)).toBeGreaterThan(Date.now() + 8 * 60_000);
      await minutesAfterDispatch(id, 9);
      await absent(shop, id).expect(409);
      await ctx.db.update(orders).set({ notReceivedAt: new Date() }).where(eq(orders.id, id));
      await minutesAfterDispatch(id, 30);
      expect((await absent(shop, id).expect(409)).body.code).toBe('CUSTOMER_ABSENT_NOT_APPLICABLE');
      expect((await orderRow(ctx, id)).status).toBe('out_for_delivery');
    });

    it('avisa o cliente, aceita pedido de revisão e bloqueia só na loja que marcou', async () => {
      const shop = await directShop();
      const other = await directShop({ at: await northOf(ctx, shop.origin, 1_200) });
      const customer = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      const first = await orderFrom(shop, customer);
      ctx.mail.outbox.length = 0;
      await markAbsent(shop, first);
      const mail = ctx.mail.to(customer.user.email).find((m) => m.subject.includes('falta registrada'))!;
      expect(mail.text).toContain('pedir revisão');
      expect(mail.text).not.toContain('nesta loja');

      const detail = (await ctx.http.get(`/v1/orders/${first}`).set(auth(customer.user)).expect(200)).body;
      expect(detail.noShow).toMatchObject({ reason: 'nobody_home', reviewRequestedAt: null, canRequestReview: true });
      const stranger = await createCustomer(ctx);
      await ctx.http.post(`/v1/orders/${first}/no-show-review`).set(auth(stranger)).send({}).expect(404);
      const reviewed = (await ctx.http.post(`/v1/orders/${first}/no-show-review`).set(auth(customer.user)).send({ message: 'Eu estava em casa' }).expect(200)).body;
      expect(reviewed.noShow).toMatchObject({ canRequestReview: false });
      await ctx.http.post(`/v1/orders/${first}/no-show-review`).set(auth(customer.user)).send({}).expect(200);
      expect(await alerts('no_show_review_requested', 'orderId', first)).toHaveLength(1);

      const second = await orderFrom(shop, customer);
      await ctx.http.post(`/v1/orders/${second}/no-show-review`).set(auth(customer.user)).send({}).expect(409);
      ctx.mail.outbox.length = 0;
      await markAbsent(shop, second);
      expect(ctx.mail.to(customer.user.email).find((m) => m.subject.includes('falta registrada'))!.text).toContain('nesta loja');

      await addToCart(ctx, customer.user, shop.variants[0]!, 1).expect(200);
      const blocked = await order(customer.user, customer.addressId);
      expect(blocked.body).toMatchObject({ code: 'ORDERS_BLOCKED', orderId: second });
      await ctx.http.delete('/v1/cart').set(auth(customer.user));
      await orderFrom(other, customer); // outra loja segue liberada

      const url = `/v1/admin/users/${customer.user.userId}/direct-orders`;
      const standing = (await ctx.http.get(url).set(auth(support)).expect(200)).body;
      expect(standing).toMatchObject({ blocked: true, limit: 2, blockedStores: [{ storeId: shop.store.id }] });
      expect(standing.occurrences.find((o: { orderId: string }) => o.orderId === first)).toMatchObject({ storeId: shop.store.id, reviewNote: 'Eu estava em casa' });
      expect((await ctx.http.post(`${url}/unblock`).set(auth(ops)).send({ reason: 'cliente estava em casa' }).expect(200)).body).toMatchObject({ blocked: false, blockedStores: [] });
    });

    it('mais de 3 ausências da mesma loja em 7 dias viram alerta', async () => {
      const shop = await directShop();
      for (let i = 0; i < 4; i++) {
        const customer = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
        const id = await orderFrom(shop, customer);
        if (i === 3) expect(await alerts('store_no_show_rate', 'storeId', shop.store.id)).toHaveLength(0);
        await markAbsent(shop, id);
      }
      expect(await alerts('store_no_show_rate', 'storeId', shop.store.id)).toHaveLength(1);
    });

    it('"cliente ausente" não conta como cancelamento da loja no relatório por loja (fica à parte)', async () => {
      const shop = await directShop();
      const first = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      await markAbsent(shop, await orderFrom(shop, first));
      const second = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      await storeAct(shop, await orderFrom(shop, second), 'refuse', { reason: 'sem estoque' }).expect(200);
      const third = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      const cancelled = await orderFrom(shop, third);
      await storeAct(shop, cancelled, 'accept').expect(200);
      await storeAct(shop, cancelled, 'cancel', { reason: 'acabou' }).expect(200);

      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
      const report = (await ctx.http.get(`/v1/admin/reports/test-summary?from=${today}&to=${today}`).set(auth(ops)).expect(200)).body;
      expect(report.data.find((r: { storeId: string }) => r.storeId === shop.store.id)).toMatchObject({ orders: 3, refused: 1, cancelledByStore: 1, noShows: 1 });

      // BUG-060: falta desfeita pelo admin deixa de ser "não compareceu" e volta a contar como cancelamento da loja; nenhum pedido some.
      await ctx.http.post(`/v1/admin/users/${first.user.userId}/direct-orders/unblock`).set(auth(ops)).send({ reason: 'cliente estava em casa' }).expect(200);
      const after = (await ctx.http.get(`/v1/admin/reports/test-summary?from=${today}&to=${today}`).set(auth(ops)).expect(200)).body;
      const row = after.data.find((r: { storeId: string }) => r.storeId === shop.store.id);
      expect(row).toMatchObject({ orders: 3, refused: 1, cancelledByStore: 2, noShows: 0 });
      expect(row.delivered + row.refused + row.cancelledByCustomer + row.cancelledByStore + row.cancelledBySystem + row.cancelledByAdmin + row.noShows).toBe(row.orders);
    });
  });

  describe('SEC-236: link de "Atualize o app"', () => {
    it('exige 2º fator recente e só aceita os prefixos permitidos (SEC-242)', async () => {
      const put = (downloadUrl: string) => ctx.http.put('/v1/admin/app-version/ios').set(auth(superAdmin)).send({ minVersion: null, latestVersion: '1.0.0', downloadUrl, reason: 'link do teste' });
      // O login com 2º fator vale por `reauth_min`; passado esse prazo a rota pede o código de novo.
      await ctx.db.update(sessions).set({ reauthAt: new Date(Date.now() - 3_600_000) }).where(eq(sessions.userId, superAdmin.userId));
      expect((await put('https://testflight.apple.com/join/abc').expect(403)).body.code).toBe('REAUTH_REQUIRED');
      await ctx.http.post('/v1/auth/reauth').set(auth(superAdmin)).send({ totpCode: totpAt(superAdmin.totpSecret!, 1) }).expect(204);
      for (const bad of ['https://evil.example/app.apk', 'https://play.google.com.evil.example/x', 'https://play.google.com@evil.example/x', 'https://play.google.com:8443/x', 'https://expo.dev/artifacts/eas/x.apk', 'https://play.google.com/store/apps/details?id=com.outro', 'https://testflight.apple.com/join/outro']) {
        expect((await put(bad).expect(400)).body.errors[0].field).toBe('downloadUrl');
      }
      await put('https://testflight.apple.com/join/abc').expect(200);
      expect((await ctx.http.get('/v1/config/app-version?platform=ios&version=0.1.0').expect(200)).body.downloadUrl).toBe('https://testflight.apple.com/join/abc');
      const [trail] = await ctx.db.select().from(auditLog).where(and(eq(auditLog.action, 'app_release.set'), eq(auditLog.targetId, 'app:ios')));
      expect(trail!.after).toMatchObject({ downloadUrl: 'https://testflight.apple.com/join/abc' });
      await put('https://play.google.com/apps/testing/br.com.webag.app').expect(200);
    });
  });

  describe('SEC-238: ponto da loja movido pelo lojista', () => {
    it('confere a região mesmo com o geocodificador respondendo e deixa trilha com antes e depois', async () => {
      const merchant = await createMerchant(ctx);
      const { id } = await createStoreViaApi(ctx, merchant);
      const patch = (lat: number, lng: number) => ctx.http.patch(`/v1/stores/${id}/profile`).set(auth(merchant)).send({ address: { cep: '07900-100', number: '12', lat, lng } });
      expect((await patch(-10, -30).expect(422)).body.code).toBe('POINT_OUT_OF_REGION');
      await patch(-23.2805, -46.7445).expect(200);
      await patch(-23.29, -46.75).expect(200);
      const trail = await ctx.db.select().from(auditLog).where(and(eq(auditLog.action, 'store.update'), eq(auditLog.targetId, id))).orderBy(auditLog.id);
      expect(trail.at(-1)!.before).toMatchObject({ lat: -23.2805, lng: -46.7445 });
      expect(trail.at(-1)!.after).toMatchObject({ lat: -23.29, lng: -46.75 });
    });

    it('loja aprovada que move o ponto para longe gera alerta para o admin; ajuste pequeno não', async () => {
      const shop = await directShop();
      const patch = (lat: number, lng: number) => ctx.http.patch(`/v1/stores/${shop.store.id}/profile`).set(auth(shop.owner)).send({ address: { cep: '07900-100', number: '12', city: 'Francisco Morato', street: 'Rua Um', lat, lng } });
      await ctx.db.execute(sql`update stores set lat = -23.2805, lng = -46.7445 where id = ${shop.store.id}`);
      await patch(-23.2815, -46.7445).expect(200); // ~110 m
      expect(await alerts('store_location_moved', 'storeId', shop.store.id)).toHaveLength(0);
      await patch(-23.3015, -46.7445).expect(200); // ~2,2 km
      const raised = await alerts('store_location_moved', 'storeId', shop.store.id);
      expect(raised).toHaveLength(1);
      expect(raised[0]!.details).toMatchObject({ distanceM: expect.any(Number) });
      expect((raised[0]!.details as { distanceM: number }).distanceM).toBeGreaterThan(2_000);
      const listed = (await ctx.http.get('/v1/admin/alerts?limit=50&kind=store_location_moved').set(auth(ops)).expect(200)).body;
      expect(listed.data.map((a: { id: string }) => a.id)).toContain(raised[0]!.id);
    });
  });

  describe('SEC-240: chaves antiabuso', () => {
    it('são HMAC enquanto o pedido está aberto e somem quando ele termina', async () => {
      const shop = await directShop();
      const device = `aparelho-${uniqueTag(12)}`;
      const customer = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      const cancelled = await orderFrom(shop, customer, { 'X-Device-Id': device });
      const open = await orderRow(ctx, cancelled);
      expect(open.directAddressKey).toMatch(/^[0-9a-f]{64}$/);
      expect(open.directDeviceHash).toMatch(/^[0-9a-f]{64}$/);
      expect(open.directDeviceHash).not.toBe(createHash('sha256').update(`direct-order:${device}`).digest('hex'));
      await ctx.http.post(`/v1/orders/${cancelled}/cancel`).set(auth(customer.user)).send({}).expect(200);
      expect(await orderRow(ctx, cancelled)).toMatchObject({ status: 'cancelled', directAddressKey: null, directDeviceHash: null });

      const delivered = await orderFrom(shop, customer, { 'X-Device-Id': device });
      await dispatch(shop, delivered);
      expect((await orderRow(ctx, delivered)).directAddressKey).not.toBeNull();
      const code = (await ctx.http.get(`/v1/orders/${delivered}`).set(auth(customer.user)).expect(200)).body.tracking.deliveryCode as string;
      await storeAct(shop, delivered, 'status', { status: 'delivered', pickupCode: code }).expect(200);
      expect(await orderRow(ctx, delivered)).toMatchObject({ status: 'delivered', directAddressKey: null, directDeviceHash: null });
    });
  });

  it('confirmação do provedor gravada quando o admin liga o pagamento (SEC-237)', async () => {
    await setFlag('pagamento_no_app', true, true);
    const [row] = await ctx.db.select().from(featureFlags).where(eq(featureFlags.key, 'pagamento_no_app'));
    expect(row!.confirmedProvider).toBe('fake');
    await setFlag('pagamento_no_app', false);
  });
});
