import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { ledgerTransactions, paymentAttempts } from '../src/platform/database/schema.js';
import { bearer, createTestApp, uniqueTag, type TestContext } from './helpers/app.js';
import { isolatedPoint, makeStore, northOf, variantOf, type TestStoreOptions } from './helpers/discovery.js';
import { createAdmin, ensureCity, ensureLegalDocs, uploadBannerImage, type RegisteredUser, type TestAdmin } from './helpers/fixtures.js';
import { addToCart, approve, attemptOf, cartView, customerAt, orderRow, placeOrder, type Shop } from './helpers/orders.js';

/** WB-401 C4/C5 e WB-417 C8 ("prova da virada"): ligar o pagamento é só parâmetro e configuração, sem migração, script nem app novo. */
describe('v1.2: virar o pagamento no app (fake) sem tocar nos pedidos diretos', () => {
  let ctx: TestContext;
  let superAdmin: TestAdmin;
  let finance: TestAdmin;

  beforeAll(async () => {
    ctx = await createTestApp();
    await ensureLegalDocs(ctx);
    await ensureCity(ctx, 'Francisco Morato');
    [superAdmin, finance] = [await createAdmin(ctx, 'super_admin'), await createAdmin(ctx, 'finance')];
  });
  afterAll(async () => {
    // A flag é global: volta ao padrão para os arquivos seguintes.
    await setInApp(true, true);
    await ctx.close();
  });

  const auth = (who: { accessToken: string }) => bearer(who.accessToken);
  const setInApp = (enabled: boolean, confirm = false) => ctx.http.put('/v1/admin/feature-flags/pagamento_no_app').set(auth(superAdmin)).send({ enabled, reason: 'teste da virada', ...(confirm ? { confirm } : {}) });
  const today = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

  async function shop(options: Partial<TestStoreOptions>): Promise<Shop & { owner: RegisteredUser }> {
    const origin = isolatedPoint();
    const store = await makeStore(ctx, { name: `Loja Virada ${uniqueTag(6)}`, at: await northOf(ctx, origin, 800), products: [{ name: 'Bolsa', priceCents: 10_000, stock: 20 }], ...options });
    return { store, variants: [await variantOf(ctx, store.productIds[0]!)], origin, owner: store.owner };
  }
  const act = (s: Shop & { owner: RegisteredUser }, orderId: string, action: string, body: Record<string, unknown> = {}) => ctx.http.post(`/v1/stores/${s.store.id}/orders/${orderId}/${action}`).set(auth(s.owner)).send(body);
  const storePage = (s: Shop) => ctx.http.get(`/v1/browse/stores/${s.store.id}?lat=${s.origin.lat}&lng=${s.origin.lng}`);

  it('ligado por padrão: loja sem conta não aparece e o pedido direto é recusado', async () => {
    const without = await shop({ payment: false });
    await storePage(without).expect(404);
    const withAccount = await shop({});
    const { user, addressId } = await customerAt(ctx, withAccount.origin, { number: uniqueTag(5) });
    await addToCart(ctx, user, withAccount.variants[0]!, 1).expect(200);
    expect((await ctx.http.get(`/v1/cart?addressId=${addressId}`).set(auth(user))).body.paymentOptions).toEqual(['pix', 'card']);
    expect((await placeOrder(ctx, user, addressId, { paymentMethod: 'on_delivery' })).body.code).toBe('PAYMENT_UNAVAILABLE');
  });

  it('desliga, faz um pedido direto, religa com confirmação: o antigo segue direto e o novo é pago de verdade', async () => {
    await setInApp(false).expect(200);
    const without = await shop({ payment: false });
    await storePage(without).expect(200);
    const account = await shop({});
    const direct = await customerAt(ctx, account.origin, { number: uniqueTag(5) });
    await addToCart(ctx, direct.user, account.variants[0]!, 1).expect(200);
    const view = await cartView(ctx, direct.user, direct.addressId);
    const created = await ctx.http.post('/v1/orders').set({ ...auth(direct.user), 'Idempotency-Key': randomUUID() }).send({ mode: 'delivery', addressId: direct.addressId, cartRevision: view.revision, expectedTotalCents: view.totalCents, paymentMethod: 'on_delivery' }).expect(201);
    const directId = created.body.id as string;

    const mode = (await ctx.http.get('/v1/admin/payment-mode').set(auth(finance)).expect(200)).body;
    expect(mode).toMatchObject({ inApp: false, flagEnabled: false, provider: 'fake', providerConfigured: true });
    expect(mode.storesWithoutPaymentAccount).toBeGreaterThan(0);
    expect(mode.openDirectOrders).toBeGreaterThan(0);
    const refused = await setInApp(true).expect(409);
    expect(refused.body).toMatchObject({ code: 'CONFIRMATION_REQUIRED', storesAffected: mode.storesWithoutPaymentAccount });
    await setInApp(true, true).expect(200);
    await storePage(without).expect(404);

    // O pedido aberto como direto termina como direto.
    await act(account, directId, 'accept').expect(200);
    await act(account, directId, 'status', { status: 'out_for_delivery' }).expect(200);
    const code = (await ctx.http.get(`/v1/orders/${directId}`).set(auth(direct.user)).expect(200)).body.tracking.deliveryCode as string;
    await act(account, directId, 'status', { status: 'delivered', pickupCode: code }).expect(200);

    // Pedido novo, mesmo valor: PIX, razão e comissão REAL, sem migração.
    const paid = await customerAt(ctx, account.origin, { number: uniqueTag(5) });
    await addToCart(ctx, paid.user, account.variants[0]!, 1).expect(200);
    const res = await placeOrder(ctx, paid.user, paid.addressId);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    const paidId = res.body.id as string;
    await approve(ctx, paid.user, (await attemptOf(ctx, paidId)).id);
    expect(await orderRow(ctx, paidId)).toMatchObject({ settlement: 'in_app', deliveryBy: 'webag', status: 'received', commissionCents: 1_000 });
    expect(await ctx.db.select().from(ledgerTransactions).where(eq(ledgerTransactions.orderId, paidId))).not.toEqual([]);
    expect(await ctx.db.select().from(ledgerTransactions).where(eq(ledgerTransactions.orderId, directId))).toEqual([]);
    expect(await ctx.db.select().from(paymentAttempts).where(eq(paymentAttempts.externalReference, directId))).toEqual([]);

    const period = `from=${today()}&to=${today()}`;
    const summary = (await ctx.http.get(`/v1/stores/${account.store.id}/finance/summary?${period}`).set(auth(account.owner)).expect(200)).body;
    expect(summary).toMatchObject({ commission: { net: { amount: 1_000 } }, simulated: { orders: 1, commission: { amount: 1_000 } } });
    const lines = (await ctx.http.get(`/v1/stores/${account.store.id}/finance/statement?${period}`).set(auth(account.owner)).expect(200)).body.data as { orderId: string; commissionSimulated: boolean; payoutStatus: string }[];
    expect(lines.find((l) => l.orderId === paidId)).toMatchObject({ commissionSimulated: false, payoutStatus: 'pending' });
    expect(lines.find((l) => l.orderId === directId)).toMatchObject({ commissionSimulated: true, payoutStatus: 'direct' });

    // DEC-161: depois da virada o teste não se mistura com as vendas reais.
    const get = async (url: string, who: { accessToken: string } = account.owner) => (await ctx.http.get(url).set(auth(who)).expect(200)).body;
    expect(summary).toMatchObject({ settlement: 'in_app', sales: { orders: 1, test: { orders: 1 }, real: { orders: 1 } } });
    expect(await get(`/v1/stores/${account.store.id}/finance/sales?${period}&settlement=direct`)).toMatchObject({ settlement: 'direct', orders: 1 });
    expect((await get(`/v1/stores/${account.store.id}/finance/sales/daily?${period}`)).data[0].orders).toBe(1);
    expect((await get(`/v1/stores/${account.store.id}/finance/statement?${period}&settlement=direct`)).data.map((l: { orderId: string }) => l.orderId)).toEqual([directId]);
    for (const [query, orderId] of [['', paidId], ['&settlement=direct', directId]] as const) {
      const base = `${period}&storeId=${account.store.id}${query}`;
      const operations = await get(`/v1/admin/reports/operations?${base}`, finance);
      expect(operations.kpis.orders).toBe(1);
      expect(operations.bySettlement).toMatchObject({ test: { orders: 1 }, real: { orders: 1 } });
      expect(operations.revenue.simulated.orders).toBe(1);
      expect(operations.revenue.orders.commission.amount).toBe(operations.revenue.ledger.commission.amount);
      expect(operations.series.reduce((n: number, day: { orders: number }) => n + day.orders, 0)).toBe(1);
      expect((await get(`/v1/admin/reports/orders?${base}`, finance)).data.map((o: { id: string }) => o.id)).toEqual([orderId]);
      const csv = (await ctx.http.get(`/v1/admin/reports/finance/revenue.csv?${base}`).set(auth(finance)).expect(200)).text;
      expect(csv.trim().split('\r\n')).toHaveLength(2);
    }
  });

  it('banner de produto ou de loja só aparece se a loja pode vender no modo atual, sem esperar o cache (review v1.2 R4)', async () => {
    const without = await shop({ payment: false });
    await setInApp(false).expect(200);
    const imageAssetId = await uploadBannerImage(ctx, superAdmin);
    const window = { startsAt: new Date(Date.now() - 60_000).toISOString(), endsAt: new Date(Date.now() + 86_400_000).toISOString() };
    const banner = async (destinationType: 'product' | 'store', destinationId: string) =>
      (await ctx.http.post('/v1/admin/banners').set(auth(superAdmin)).send({ title: 'Banner', imageAssetId, destinationType, destinationId, ...window }).expect(201)).body.id as string;
    const ids = [await banner('product', without.store.productIds[0]!), await banner('store', without.store.id)];
    const live = async () => ((await ctx.http.get('/v1/banners').expect(200)).body.data as { id: string }[]).map((b) => b.id).filter((id) => ids.includes(id));

    expect((await live()).sort()).toEqual([...ids].sort());
    await setInApp(true, true).expect(200);
    expect(await live()).toEqual([]); // loja sem conta de recebimento não vende com o pagamento ligado
    await setInApp(false).expect(200);
    expect((await live()).sort()).toEqual([...ids].sort());
    for (const id of ids) await ctx.http.patch(`/v1/admin/banners/${id}`).set(auth(superAdmin)).send({ active: false }).expect(200);
  });
});
