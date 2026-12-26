import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { DataExportService } from '../src/modules/privacy/data-export.service.js';
import { testGuests, users } from '../src/platform/database/schema.js';
import { bearer, createTestApp, STRONG_PASSWORD, uniqueTag, type TestContext } from './helpers/app.js';
import { isolatedPoint, makeStore, northOf, variantOf } from './helpers/discovery.js';
import { acceptedCustomer, createAdmin, createMerchant, createStoreViaApi, ensureCities, ensureCity, ensureLegalDocs, reauth, type TestAdmin } from './helpers/fixtures.js';
import { addToCart, cartView } from './helpers/orders.js';

/**
 * SEC-241 / DEC-164: o convite do teste fechado vale SÓ por e-mail confirmado. Nasceu da PoC do Security
 * (`docs/seguranca/poc/sec-241-guest-claim.e2e-spec.ts.txt`), com as expectativas invertidas.
 */
describe('SEC-241: convite do teste fechado só por e-mail confirmado', () => {
  let ctx: TestContext;
  let superAdmin: TestAdmin;
  let ops: TestAdmin;
  const variants: Awaited<ReturnType<typeof variantOf>>[] = [];

  const setFlag = (key: string, enabled: boolean, extra: Record<string, unknown> = {}) =>
    ctx.http.put(`/v1/admin/feature-flags/${key}`).set(bearer(superAdmin.accessToken)).send({ enabled, reason: 'teste automatizado', ...extra }).expect(200);

  beforeAll(async () => {
    ctx = await createTestApp();
    await ensureLegalDocs(ctx);
    await ensureCity(ctx, 'Francisco Morato');
    [superAdmin, ops] = [await createAdmin(ctx, 'super_admin'), await createAdmin(ctx, 'operations')];
    await setFlag('pagamento_no_app', false);
    const store = await makeStore(ctx, { name: `Loja SEC241 ${uniqueTag(6)}`, at: await northOf(ctx, isolatedPoint(), 800), payment: false, pickupEnabled: true, products: [{ name: 'Pote', priceCents: 2_000, stock: 50 }] });
    variants.push(await variantOf(ctx, store.productIds[0]!));
    await setFlag('teste_fechado', true);
  });
  afterAll(async () => {
    await setFlag('teste_fechado', false);
    await setFlag('pagamento_no_app', true, { confirm: true });
    await ctx.close();
  });

  const uniquePhone = () => `119${String(Math.floor(Math.random() * 100_000_000)).padStart(8, '0')}`;
  const invite = (body: object) => ctx.http.post('/v1/admin/test-guests').set(bearer(ops.accessToken)).send(body);
  const register = async (email: string, phone = uniquePhone()) =>
    ctx.http.post('/v1/auth/register').send({ name: 'Pessoa Teste', email, phone, password: STRONG_PASSWORD, adultDeclaration: true, acceptedDocuments: await acceptedCustomer(ctx) });
  const verify = (token: string, email: string) => ctx.http.post('/v1/auth/email/verify').set(bearer(token)).send({ code: ctx.mail.lastCode(email) });
  const lineOf = async (emailKey: string) => (await ctx.db.select().from(testGuests).where(eq(testGuests.emailKey, emailKey)))[0]!;
  const userRow = async (id: string) => (await ctx.db.select().from(users).where(eq(users.id, id)))[0]!;
  /** Na vida real espera-se os 60 s do reenvio; no teste apaga-se a chave do intervalo. */
  const skipResendInterval = async (userId: string) => {
    for (const k of await ctx.redis.keys(`*code:int:*${userId}*`)) await ctx.redis.del(k);
  };

  async function account(email: string, phone?: string) {
    const reg = await register(email, phone);
    expect(reg.status, JSON.stringify(reg.body)).toBe(201);
    return { token: reg.body.tokens.accessToken as string, userId: reg.body.user.id as string, email };
  }

  async function pickupOrder(who: { token: string; userId: string; email: string }) {
    const user = { accessToken: who.token, email: who.email, userId: who.userId, password: STRONG_PASSWORD, refreshToken: '', ip: '' };
    await addToCart(ctx, user, variants[0]!, 1).expect(200);
    const { revision, totalCents } = await cartView(ctx, user, undefined);
    return ctx.http.post('/v1/orders').set({ ...bearer(who.token), 'Idempotency-Key': randomUUID() }).send({ mode: 'pickup', cartRevision: revision, expectedTotalCents: totalCents, paymentMethod: 'on_delivery' });
  }

  it('PoC e-mail: apelido do convidado não vai para o e-mail do atacante nem dá pedido; a convidada entra e pede', async () => {
    const tag = uniqueTag(8);
    await invite({ email: `vitima.${tag}@gmail.com` }).expect(201);
    const attacker = await account(`vitima${tag}+x@gmail.com`);
    expect((await lineOf(`vitima${tag}@gmail.com`)).claimedByUserId).toBeNull();

    const mine = `atacante-${tag}@teste.webag.local`;
    await skipResendInterval(attacker.userId);
    const moved = await ctx.http.post('/v1/auth/email/correct').set(bearer(attacker.token)).send({ newEmail: mine, password: STRONG_PASSWORD });
    expect([moved.status, moved.body.code]).toEqual([403, 'NOT_INVITED']);
    // A conta continua no apelido, cujo código vai para a caixa da convidada: o atacante não confirma nem pede.
    const unconfirmed = await pickupOrder(attacker);
    expect([unconfirmed.status, unconfirmed.body.code]).toEqual([422, 'EMAIL_UNVERIFIED']);

    const victim = await account(`vitima.${tag}@gmail.com`);
    await verify(victim.token, victim.email).expect(204);
    expect((await lineOf(`vitima${tag}@gmail.com`)).claimedByUserId).toBe(victim.userId);
    const ok = await pickupOrder(victim);
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
  });

  it('PoC celular: convite exige e-mail; o celular anotado não abre conta nem pedido de quem tem outro e-mail', async () => {
    const tag = uniqueTag(8);
    const phone = uniquePhone();
    const noEmail = await invite({ phone }).expect(400);
    expect(noEmail.body.code).toBe('VALIDATION_FAILED');
    await invite({ email: `dona.${tag}@teste.webag.local`, phone }).expect(201);
    const refused = await register(`atacante2-${tag}@teste.webag.local`, phone);
    expect([refused.status, refused.body.code]).toEqual([403, 'NOT_INVITED']);

    // Conta que já existia antes do fechamento, com o mesmo celular: confirmada, mas sem e-mail convidado.
    await setFlag('teste_fechado', false);
    const old = await account(`antigo-${tag}@teste.webag.local`, phone);
    await verify(old.token, old.email).expect(204);
    await setFlag('teste_fechado', true);
    const order = await pickupOrder(old);
    expect([order.status, order.body.code]).toEqual([403, 'NOT_INVITED']);
    expect((await lineOf(`dona.${tag}@teste.webag.local`)).claimedByUserId).toBeNull();
  });

  it('o convite só é reivindicado com o e-mail confirmado; sem confirmar, o pedido pede a confirmação', async () => {
    const tag = uniqueTag(8);
    await invite({ email: `bia.${tag}@gmail.com` }).expect(201);
    const bia = await account(`Bia${tag}+Loja@GoogleMail.com`.toLowerCase());
    const early = await pickupOrder(bia);
    expect([early.status, early.body.code]).toEqual([422, 'EMAIL_UNVERIFIED']);
    expect((await lineOf(`bia${tag}@gmail.com`)).claimedByUserId).toBeNull();
    await verify(bia.token, bia.email).expect(204);
    expect((await lineOf(`bia${tag}@gmail.com`)).claimedByUserId).toBe(bia.userId);
    // Confirmada, a linha é dela: outro apelido não cria segunda conta.
    expect((await register(`b.ia${tag}@gmail.com`)).body.code).toBe('NOT_INVITED');
    expect((await pickupOrder(bia)).status).toBe(201);
  });

  it('o vínculo é conferido no pedido: linha presa a uma conta de outro e-mail (dado antigo) não vale nem vaza na exportação', async () => {
    const tag = uniqueTag(8);
    await setFlag('teste_fechado', false);
    const other = await account(`outro-${tag}@teste.webag.local`);
    await verify(other.token, other.email).expect(204);
    await setFlag('teste_fechado', true);
    const phone = uniquePhone();
    await invite({ name: 'Nome Sigiloso', email: `alvo.${tag}@teste.webag.local`, phone }).expect(201);
    await ctx.db.update(testGuests).set({ claimedByUserId: other.userId, claimedAt: new Date() }).where(eq(testGuests.emailKey, `alvo.${tag}@teste.webag.local`));

    const refused = await pickupOrder(other);
    expect([refused.status, refused.body.code]).toEqual([403, 'NOT_INVITED']);
    const exported = await ctx.app.get(DataExportService).collect(other.userId);
    expect(exported.testInvitation).toEqual([]);
    expect(JSON.stringify(exported)).not.toContain('Nome Sigiloso');
    expect(JSON.stringify(exported)).not.toContain(phone);
  });

  it('a própria exportação traz o convite de quem tem o e-mail confirmado convidado', async () => {
    const tag = uniqueTag(8);
    await invite({ name: 'Carla', email: `carla.${tag}@teste.webag.local` }).expect(201);
    const carla = await account(`carla.${tag}@teste.webag.local`);
    expect((await ctx.app.get(DataExportService).collect(carla.userId)).testInvitation).toEqual([]);
    await verify(carla.token, carla.email).expect(204);
    expect((await ctx.app.get(DataExportService).collect(carla.userId)).testInvitation).toMatchObject([{ name: 'Carla' }]);
  });

  it('quem tem o e-mail ocupado por outro recupera pelo "esqueci a senha", que confirma o e-mail e reserva o convite', async () => {
    const tag = uniqueTag(8);
    await invite({ email: `dono.${tag}@teste.webag.local` }).expect(201);
    const squatter = await account(`dono.${tag}@teste.webag.local`);
    await skipResendInterval(squatter.userId);
    await ctx.http.post('/v1/auth/password/forgot').send({ email: squatter.email }).expect(202);
    const reset = await ctx.http.post('/v1/auth/password/reset').send({ email: squatter.email, code: ctx.mail.lastCode(squatter.email), newPassword: 'outra-senha-bem-forte-9' }).expect(200);
    expect((await lineOf(squatter.email)).claimedByUserId).toBe(squatter.userId);
    // As sessões de quem ocupou o e-mail caem na redefinição.
    await ctx.http.get('/v1/me').set(bearer(squatter.token)).expect(401);
    const owner = { token: reset.body.tokens.accessToken as string, userId: squatter.userId, email: squatter.email };
    const ok = await pickupOrder(owner);
    expect(ok.status, JSON.stringify(ok.body)).toBe(201);
  });

  it('funcionário de loja: o aceite do convite de equipe também exige o e-mail na lista e já o reserva', async () => {
    const tag = uniqueTag(8);
    await setFlag('teste_fechado', false);
    await ensureCities(ctx);
    const owner = await createMerchant(ctx);
    const store = await createStoreViaApi(ctx, owner);
    await reauth(ctx, owner);
    await setFlag('teste_fechado', true);
    const email = `equipe.${tag}@teste.webag.local`;
    await ctx.http.post(`/v1/stores/${store.id}/members/invitations`).set(bearer(owner.accessToken)).send({ email, name: 'Equipe Teste', permissions: ['orders'] }).expect(201);
    const token = /token=([A-Za-z0-9_-]+)/.exec(ctx.mail.to(email).at(-1)!.text)![1]!;
    const accept = () => ctx.http.post('/v1/auth/store-invitations/accept').send({ token, password: STRONG_PASSWORD });
    expect((await accept()).body.code).toBe('NOT_INVITED');
    await invite({ email }).expect(201);
    await accept().expect(200);
    const [user] = await ctx.db.select().from(users).where(eq(users.email, email));
    expect((await lineOf(email)).claimedByUserId).toBe(user!.id);
  });

  it('SEC-245: corrigir o e-mail não leva a conta para fora da lista (403 NOT_INVITED, nada muda)', async () => {
    const tag = uniqueTag(8);
    const bait = `isca.${tag}@teste.webag.local`;
    await invite({ email: bait }).expect(201);
    const who = await account(bait);
    const free = `livre.${tag}@teste.webag.local`;
    await skipResendInterval(who.userId);
    const refused = await ctx.http.post('/v1/auth/email/correct').set(bearer(who.token)).send({ newEmail: free, password: STRONG_PASSWORD });
    expect([refused.status, refused.body.code]).toEqual([403, 'NOT_INVITED']);
    expect((await userRow(who.userId)).email).toBe(bait);
    expect(ctx.mail.to(free)).toEqual([]);
    // O código enviado ao endereço convidado continua valendo.
    await verify(who.token, bait).expect(204);
    expect((await lineOf(bait)).claimedByUserId).toBe(who.userId);
  });

  it('SEC-245: e-mail convidado já usado por outra conta não recebe a correção', async () => {
    const tag = uniqueTag(8);
    await invite({ email: `usado${tag}@gmail.com` }).expect(201);
    await invite({ email: `eu.${tag}@teste.webag.local` }).expect(201);
    const owner = await account(`usado${tag}@gmail.com`);
    await verify(owner.token, owner.email).expect(204);
    const who = await account(`eu.${tag}@teste.webag.local`);
    await skipResendInterval(who.userId);
    const refused = await ctx.http.post('/v1/auth/email/correct').set(bearer(who.token)).send({ newEmail: `u.sado${tag}+2@gmail.com`, password: STRONG_PASSWORD });
    expect([refused.status, refused.body.code]).toEqual([403, 'NOT_INVITED']);
    expect((await userRow(who.userId)).email).toBe(who.email);
  });

  it('corrigir o e-mail para outro convidado solta o convite preso à conta', async () => {
    const tag = uniqueTag(8);
    await invite({ email: `solta.${tag}@teste.webag.local` }).expect(201);
    await invite({ email: `novo.${tag}@teste.webag.local` }).expect(201);
    const who = await account(`solta.${tag}@teste.webag.local`);
    // Vínculo anterior à correção (conta não confirmada com linha presa).
    await ctx.db.update(testGuests).set({ claimedByUserId: who.userId, claimedAt: new Date() }).where(eq(testGuests.emailKey, who.email));
    await skipResendInterval(who.userId);
    await ctx.http.post('/v1/auth/email/correct').set(bearer(who.token)).send({ newEmail: `novo.${tag}@teste.webag.local`, password: STRONG_PASSWORD }).expect(204);
    expect(await lineOf(who.email)).toMatchObject({ claimedByUserId: null, claimedAt: null });
  });

  it('código mandado a um endereço não confirma outro (corrida entre confirmar/redefinir e corrigir o e-mail)', async () => {
    const tag = uniqueTag(8);
    await setFlag('teste_fechado', false);
    const who = await account(`meu-${tag}@teste.webag.local`);
    await setFlag('teste_fechado', true);
    await invite({ email: `cobicado.${tag}@gmail.com` }).expect(201);
    // Simula a janela da corrida: o e-mail muda e o código do endereço antigo continua ativo.
    const stolen = `cobicado${tag}+y@gmail.com`;
    await ctx.db.update(users).set({ email: stolen }).where(eq(users.id, who.userId));
    const res = await verify(who.token, who.email);
    expect([res.status, res.body.code]).toEqual([400, 'CODE_INVALID']);

    await ctx.http.post('/v1/auth/password/forgot').send({ email: stolen }).expect(202);
    // O código de redefinição sai para o endereço atual; forjamos o destino antigo para representar o código emitido antes da troca.
    const code = ctx.mail.lastCode(stolen);
    await ctx.db.execute(`update auth_codes set destination_email = '${who.email}' where user_id = '${who.userId}' and purpose = 'reset_password'`);
    const reset = await ctx.http.post('/v1/auth/password/reset').send({ email: stolen, code, newPassword: 'outra-senha-bem-forte-9' });
    expect([reset.status, reset.body.code]).toEqual([400, 'CODE_INVALID']);
    expect((await userRow(who.userId)).emailVerifiedAt).toBeNull();
    expect((await lineOf(`cobicado${tag}@gmail.com`)).claimedByUserId).toBeNull();
  });
});
