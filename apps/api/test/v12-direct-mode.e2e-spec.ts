import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { vi } from 'vitest';
import { GEOCODING_PROVIDER, type GeocodingProvider } from '../src/modules/stores/index.js';
import { OrdersService } from '../src/modules/orders/orders.service.js';
import { auditLog, banners, ledgerTransactions, orderEvents, orders, paymentAttempts, productVariants, sessions, users } from '../src/platform/database/schema.js';
import { bearer, createTestApp, totpAt, uniqueTag, type TestContext } from './helpers/app.js';
import { isolatedPoint, makeStore, northOf, variantOf, type TestStoreOptions } from './helpers/discovery.js';
import { useParam } from './helpers/fees.js';
import { createAdmin, createCustomer, createMerchant, createStoreViaApi, CPF_DOCS, ensureCategory, ensureCity, ensureLegalDocs, jpegBuffer, uploadFile, type RegisteredUser, type TestAdmin } from './helpers/fixtures.js';
import { validateAgainst } from './helpers/openapi-schema.js';
import { maskName } from '../src/platform/http/pii-mask.js';
import { addToCart, cartView, customerAt, orderRow, type Shop } from './helpers/orders.js';

// ADR-021: a API inteira sobe SEM nenhuma credencial de pagamento. Precisa valer antes do import do AppModule (a env é lida no boot).
const previous = vi.hoisted(() => {
  const value = process.env.PAYMENT_PROVIDER;
  process.env.PAYMENT_PROVIDER = 'none';
  return value;
});

describe('v1.2: teste real sem pagamento no app (PAYMENT_PROVIDER=none, WB-400 a 404, 417, 421)', () => {
  let ctx: TestContext;
  let superAdmin: TestAdmin;
  let ops: TestAdmin;
  let support: TestAdmin;
  let finance: TestAdmin;
  let ordersService: OrdersService;

  beforeAll(async () => {
    ctx = await createTestApp();
    await ensureLegalDocs(ctx);
    await ensureCity(ctx, 'Francisco Morato');
    [superAdmin, ops, support, finance] = [await createAdmin(ctx, 'super_admin'), await createAdmin(ctx, 'operations'), await createAdmin(ctx, 'support'), await createAdmin(ctx, 'finance')];
    ordersService = ctx.app.get(OrdersService);
    // DEC-148: a janela do motoboy da Webag não pode travar a entrega da própria loja: fica fechada o teste inteiro.
    await useParam(ctx, 'logistica_horario', '00:00-00:01');
  });
  afterAll(async () => {
    await useParam(ctx, 'logistica_horario', '00:00-23:59');
    await useParam(ctx, 'pedidos_abertos_sem_pagamento_max', 3);
    await ctx.close();
    if (previous === undefined) delete process.env.PAYMENT_PROVIDER;
    else process.env.PAYMENT_PROVIDER = previous;
  });

  const auth = (who: { accessToken: string }) => bearer(who.accessToken);
  const stockOf = async (variantId: string) => (await ctx.db.select().from(productVariants).where(eq(productVariants.id, variantId)))[0]!;
  const today = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

  /** Loja aprovada e SEM conta de recebimento. */
  async function directShop(specs: { name: string; priceCents: number; stock?: number; promoPriceCents?: number }[], options: Partial<TestStoreOptions> = {}): Promise<Shop & { owner: RegisteredUser }> {
    const origin = isolatedPoint();
    const store = await makeStore(ctx, { name: `Loja Direta ${uniqueTag(6)}`, at: await northOf(ctx, origin, 800), payment: false, pickupEnabled: true, products: specs, ...options });
    const variants = await Promise.all(store.productIds.map((id) => variantOf(ctx, id)));
    return { store, variants, origin, owner: store.owner };
  }

  async function place(user: RegisteredUser, addressId: string | undefined, over: Record<string, unknown> = {}, headers: Record<string, string> = {}, key = randomUUID()) {
    const { revision, totalCents } = await cartView(ctx, user, addressId);
    return ctx.http
      .post('/v1/orders')
      .set({ ...auth(user), 'Idempotency-Key': key, ...headers })
      .send({ mode: addressId ? 'delivery' : 'pickup', ...(addressId ? { addressId } : {}), cartRevision: revision, expectedTotalCents: totalCents, paymentMethod: 'on_delivery', ...over });
  }

  /** Pedido pronto para asserções: loja, cliente e um item na sacola. */
  async function newOrder(shop: Shop, customer?: { user: RegisteredUser; addressId: string }, over: Record<string, unknown> = {}) {
    const c = customer ?? (await customerAt(ctx, shop.origin, { number: uniqueTag(5) }));
    await addToCart(ctx, c.user, shop.variants[0]!, 1).expect(200);
    const res = await place(c.user, c.addressId, over);
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return { ...c, orderId: res.body.id as string, body: res.body };
  }

  const storeAct = (shop: { store: { id: string }; owner: RegisteredUser }, orderId: string, action: string, body: Record<string, unknown> = {}) =>
    ctx.http.post(`/v1/stores/${shop.store.id}/orders/${orderId}/${action}`).set(auth(shop.owner)).send(body);
  const customerOrder = async (user: RegisteredUser, orderId: string) => (await ctx.http.get(`/v1/orders/${orderId}`).set(auth(user)).expect(200)).body;

  async function deliver(shop: Shop & { owner: RegisteredUser }, user: RegisteredUser, orderId: string): Promise<void> {
    await storeAct(shop, orderId, 'accept').expect(200);
    await storeAct(shop, orderId, 'status', { status: 'out_for_delivery' }).expect(200);
    const code = (await customerOrder(user, orderId)).tracking.deliveryCode as string;
    await storeAct(shop, orderId, 'status', { status: 'delivered', pickupCode: code }).expect(200);
  }

  /** Produção sem `GEOCODER_URL`: o CEP existe, mas não vem coordenada. */
  const noCoordinates = () =>
    vi.spyOn(ctx.app.get<GeocodingProvider>(GEOCODING_PROVIDER), 'lookup').mockImplementation((cep) => Promise.resolve({ cep: cep.replace(/\D/g, ''), street: 'Rua do CEP', neighborhood: 'Centro', city: 'Francisco Morato', state: 'SP', lat: null, lng: null }));

  describe('modo de pagamento (WB-401)', () => {
    it('sem provedor a flag efetiva é falsa e não dá para ligar (409); motivo obrigatório; só o super admin', async () => {
      const flags = (await ctx.http.get('/v1/config/flags').expect(200)).body.flags;
      expect(flags.pagamento_no_app).toBe(false);
      const mode = (await ctx.http.get('/v1/admin/payment-mode').set(auth(support)).expect(200)).body;
      expect(mode).toMatchObject({ inApp: false, provider: 'none', providerConfigured: false });
      const on = await ctx.http.put('/v1/admin/feature-flags/pagamento_no_app').set(auth(superAdmin)).send({ enabled: true, reason: 'ligar o pagamento', confirm: true }).expect(409);
      expect(on.body.code).toBe('PAYMENT_PROVIDER_NOT_CONFIGURED');
      await ctx.http.put('/v1/admin/feature-flags/pagamento_no_app').set(auth(superAdmin)).send({ enabled: false }).expect(400);
      await ctx.http.put('/v1/admin/feature-flags/pagamento_no_app').set(auth(ops)).send({ enabled: false, reason: 'tentativa indevida' }).expect(403);
      await ctx.http.get('/v1/admin/payment-mode').expect(401);
    });

    it('webhook e conexão de conta não existem sem provedor (401 e 503), sem chamar nada externo', async () => {
      await ctx.http.post('/v1/webhooks/none').send({}).expect(401);
      await ctx.http.post('/v1/webhooks/fake').send({}).expect(404);
      const merchant = await createMerchant(ctx);
      const { id } = await createStoreViaApi(ctx, merchant);
      const res = await ctx.http.post(`/v1/stores/${id}/payment-account/connect`).set(auth(merchant)).send({}).expect(503);
      expect(res.body.code).toBe('PAYMENT_PROVIDER_NOT_CONFIGURED');
    });

    it('a loja completa o cadastro, é aprovada e aparece sem conta de recebimento; o painel não pede a conta', async () => {
      const merchant = await createMerchant(ctx);
      const store = await createStoreViaApi(ctx, merchant);
      const categoryId = await ensureCategory(ctx);
      await ctx.http.patch(`/v1/stores/${store.id}/profile`).set(auth(merchant)).send({ name: 'Loja sem MP', mainCategoryId: categoryId, whatsapp: '(11) 98888-7777', address: { cep: '07900-100', number: '12' } }).expect(200);
      for (const kind of CPF_DOCS) {
        const sent = await uploadFile(ctx, merchant, { storeId: store.id, purpose: 'store_document', contentType: 'image/jpeg', body: await jpegBuffer(600, 400) });
        await ctx.http.post(`/v1/stores/${store.id}/documents`).set(auth(merchant)).send({ kind, uploadId: (sent.completed!.body as { id: string }).id }).expect(204);
      }
      const onboarding = (await ctx.http.get(`/v1/stores/${store.id}/onboarding`).set(auth(merchant)).expect(200)).body;
      expect(onboarding).toMatchObject({ complete: true, paymentAccount: null, paymentAccountRequired: false });
      await ctx.http.post(`/v1/stores/${store.id}/submit`).set(auth(merchant)).send({}).expect(200);
      const detail = (await ctx.http.get(`/v1/admin/stores/${store.id}`).set(auth(ops)).expect(200)).body;
      for (const doc of detail.documents as { id: string }[]) await ctx.http.post(`/v1/admin/stores/${store.id}/documents/${doc.id}/access`).set(auth(ops)).send({ reason: 'initial_review' }).expect(200);
      const approved = (await ctx.http.post(`/v1/admin/stores/${store.id}/approve`).set(auth(ops)).send({}).expect(200)).body;
      expect(approved).toMatchObject({ status: 'approved', paymentAccountRequired: false, locationSource: 'geocoder', providerFeePct: { pix: 0, card: 0 } });
    });
  });

  describe('localização da loja sem geocodificador (WB-421, DEC-157)', () => {
    it('ponto do aparelho do lojista vale se estiver na região; fora dela 422', async () => {
      const merchant = await createMerchant(ctx);
      const { id } = await createStoreViaApi(ctx, merchant);
      const spy = noCoordinates();
      const address = { cep: '07999-000', number: '5', street: 'Rua Nova' };
      const out = await ctx.http.patch(`/v1/stores/${id}/profile`).set(auth(merchant)).send({ address: { ...address, lat: 23.28, lng: -46.74 } });
      expect(out.status, JSON.stringify(out.body)).toBe(422);
      expect(out.body.code).toBe('POINT_OUT_OF_REGION');
      const ok = await ctx.http.patch(`/v1/stores/${id}/profile`).set(auth(merchant)).send({ address: { ...address, lat: -23.281, lng: -46.745 } }).expect(200);
      expect(ok.body).toMatchObject({ locationSource: 'merchant', address: { lat: -23.281, lng: -46.745 } });
      // Salvar de novo o mesmo CEP e número sem ponto mantém o que já existe.
      const kept = await ctx.http.patch(`/v1/stores/${id}/profile`).set(auth(merchant)).send({ address }).expect(200);
      expect(kept.body.address).toMatchObject({ lat: -23.281, lng: -46.745 });
      spy.mockRestore();
    });

    it('sem ponto o cadastro segue, a aprovação é bloqueada até o admin informar (auditado)', async () => {
      const merchant = await createMerchant(ctx);
      const { id } = await createStoreViaApi(ctx, merchant);
      const spy = noCoordinates();
      const categoryId = await ensureCategory(ctx);
      const saved = await ctx.http.patch(`/v1/stores/${id}/profile`).set(auth(merchant)).send({ name: 'Sem ponto', mainCategoryId: categoryId, whatsapp: '(11) 98888-7777', address: { cep: '07999-000', number: '7', street: 'Rua Sem Ponto' } });
      expect(saved.status, JSON.stringify(saved.body)).toBe(200);
      expect(saved.body).toMatchObject({ locationSource: null, address: { lat: null, lng: null } });
      spy.mockRestore();
      for (const kind of CPF_DOCS) {
        const sent = await uploadFile(ctx, merchant, { storeId: id, purpose: 'store_document', contentType: 'image/jpeg', body: await jpegBuffer(600, 400) });
        await ctx.http.post(`/v1/stores/${id}/documents`).set(auth(merchant)).send({ kind, uploadId: (sent.completed!.body as { id: string }).id }).expect(204);
      }
      await ctx.http.post(`/v1/stores/${id}/submit`).set(auth(merchant)).send({}).expect(200);
      const detail = (await ctx.http.get(`/v1/admin/stores/${id}`).set(auth(ops)).expect(200)).body;
      for (const doc of detail.documents as { id: string }[]) await ctx.http.post(`/v1/admin/stores/${id}/documents/${doc.id}/access`).set(auth(ops)).send({ reason: 'initial_review' }).expect(200);
      const blocked = await ctx.http.post(`/v1/admin/stores/${id}/approve`).set(auth(ops)).send({}).expect(409);
      expect(blocked.body.code).toBe('STORE_LOCATION_MISSING');
      const location = { lat: -23.2815, lng: -46.7449, reason: 'conferido no mapa' };
      await ctx.http.put(`/v1/admin/stores/${id}/location`).set(auth(support)).send(location).expect(403);
      await ctx.http.put(`/v1/admin/stores/${id}/location`).set(auth(merchant)).send(location).expect(403);
      await ctx.http.put(`/v1/admin/stores/${id}/location`).set(auth(ops)).send({ ...location, lat: 23.28 }).expect(422);
      await ctx.http.put(`/v1/admin/stores/${id}/location`).set(auth(ops)).send({ lat: -23.28, lng: -46.74 }).expect(400);
      await ctx.http.put(`/v1/admin/stores/${id}/location`).set(auth(ops)).send(location).expect(200);
      expect((await ctx.http.post(`/v1/admin/stores/${id}/approve`).set(auth(ops)).send({}).expect(200)).body.locationSource).toBe('admin');
      const [log] = await ctx.db.select().from(auditLog).where(and(eq(auditLog.action, 'store.location_set'), eq(auditLog.targetId, id)));
      expect(log).toMatchObject({ reason: 'conferido no mapa', actorId: ops.userId });
    });
  });

  describe('fluxo completo cliente -> loja -> entregue (WB-400, 402, 417)', () => {
    it('entrega pela loja: pedido nasce recebido, sem provedor, sem razão, com comissão simulada de 10%', async () => {
      const shop = await directShop([{ name: 'Camiseta', priceCents: 10_000, stock: 5 }]);
      const { user, addressId } = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      // A loja sem conta MP aparece na vitrine e aceita sacola (B3).
      expect((await ctx.http.get(`/v1/browse/stores/${shop.store.id}?lat=${shop.origin.lat}&lng=${shop.origin.lng}`).expect(200)).body.delivery.available).toBe(true);
      await addToCart(ctx, user, shop.variants[0]!, 2).expect(200);
      const cart = (await ctx.http.get(`/v1/cart?addressId=${addressId}`).set(auth(user)).expect(200)).body;
      expect(cart).toMatchObject({ paymentOptions: ['on_delivery'], checkout: { canCheckout: true, testMaxOrder: { amount: 100_000 } }, summary: { serviceFee: { amount: 0 } } });

      const total = cart.summary.total.amount as number;
      const fee = cart.summary.delivery.amount as number;
      const wrong = await ctx.http.post('/v1/orders').set({ ...auth(user), 'Idempotency-Key': randomUUID() }).send({ mode: 'delivery', addressId, cartRevision: cart.revision, expectedTotalCents: total, paymentMethod: 'pix' }).expect(409);
      expect(wrong.body.code).toBe('PAYMENT_UNAVAILABLE');
      await ctx.http.post('/v1/orders').set({ ...auth(user), 'Idempotency-Key': randomUUID() }).send({ mode: 'delivery', addressId, cartRevision: cart.revision, expectedTotalCents: total, paymentMethod: 'on_delivery', payerDocument: '12345678909' }).expect(400);
      await ctx.http.post('/v1/card-intents').set(auth(user)).send({ mode: 'delivery', addressId, cartRevision: cart.revision, expectedTotalCents: total }).expect(409);

      const key = randomUUID();
      const send = () => ctx.http.post('/v1/orders').set({ ...auth(user), 'Idempotency-Key': key }).send({ mode: 'delivery', addressId, cartRevision: cart.revision, expectedTotalCents: total, paymentMethod: 'on_delivery' });
      const created = await send();
      expect(created.status, JSON.stringify(created.body)).toBe(201);
      expect(created.body).toMatchObject({ status: 'received', payment: { method: 'on_delivery', status: 'not_applicable' }, refund: null, tracking: null, allowedActions: ['cancel', 'contact_store'] });
      expect(created.body.timeline.map((t: { status: string }) => t.status)).toEqual(['received']);
      const orderId = created.body.id as string;
      expect((await send().expect(200)).body.id).toBe(orderId); // toque duplo / 3G (WB-400 C4)
      await ctx.http.get(`/v1/orders/${orderId}/payment`).set(auth(user)).expect(404);
      expect(await stockOf(shop.variants[0]!)).toMatchObject({ stock: 3, reserved: 0 });
      expect((await ctx.http.get(`/v1/cart?addressId=${addressId}`).set(auth(user))).body.items).toEqual([]);
      const row = await orderRow(ctx, orderId);
      expect(row).toMatchObject({ settlement: 'direct', deliveryBy: 'store', paymentMethod: 'on_delivery', paymentAttemptId: null, applicationFeeCents: 0, serviceFeeCents: 0, commissionCents: 2_000, paymentExpiresAt: null });
      expect(row.paidAt).not.toBeNull();
      expect(await ctx.db.select().from(paymentAttempts).where(eq(paymentAttempts.externalReference, orderId))).toEqual([]);

      const view = (await ctx.http.get(`/v1/stores/${shop.store.id}/orders/${orderId}`).set(auth(shop.owner)).expect(200)).body;
      expect(view).toMatchObject({ settlement: 'direct', deliveryBy: 'store', values: { commission: { amount: 2_000 }, commissionSimulated: true, storeResult: { amount: total - 2_000 } }, customer: { phone: expect.any(String) }, allowedActions: ['accept', 'refuse'] });
      expect(JSON.stringify(view)).not.toContain(row.pickupCode!);
      expect((await ctx.http.get(`/v1/stores/${shop.store.id}/orders/${orderId}/ticket`).set(auth(shop.owner)).expect(200)).body).toMatchObject({ settlement: 'direct', deliveryBy: 'store' });

      // A entrega é da loja: não há corrida da Webag.
      await storeAct(shop, orderId, 'accept').expect(200);
      expect((await storeAct(shop, orderId, 'status', { status: 'ready_for_collection' }).expect(409)).body.code).toBe('INVALID_TRANSITION');
      await storeAct(shop, orderId, 'status', { status: 'in_preparation' }).expect(200);
      const out = await storeAct(shop, orderId, 'status', { status: 'out_for_delivery' }).expect(200);
      expect(out.body).toMatchObject({ status: 'out_for_delivery', logistics: null, allowedActions: ['complete', 'cancel'] });
      const tracking = (await customerOrder(user, orderId)).tracking;
      expect(tracking).toMatchObject({ status: 'out_for_delivery', courierFirstName: null, deliveryCode: expect.stringMatching(/^\d{4}$/) });
      const bad = tracking.deliveryCode === '0000' ? '1111' : '0000';
      expect((await storeAct(shop, orderId, 'status', { status: 'delivered', pickupCode: bad }).expect(422)).body.code).toBe('PICKUP_CODE_INVALID');
      await storeAct(shop, orderId, 'status', { status: 'delivered' }).expect(422);
      expect((await storeAct(shop, orderId, 'status', { status: 'delivered', pickupCode: tracking.deliveryCode }).expect(200)).body.status).toBe('delivered');
      const done = await customerOrder(user, orderId);
      expect(done).toMatchObject({ status: 'delivered', tracking: { status: 'delivered', deliveryCode: null } });
      expect(done.allowedActions).toEqual(expect.arrayContaining(['rate', 'request_exchange']));

      // Nada de razão, nada de texto de pagamento ou estorno (WB-400 C8).
      expect(await ctx.db.select().from(ledgerTransactions).where(eq(ledgerTransactions.orderId, orderId))).toEqual([]);
      await vi.waitFor(() => expect(ctx.mail.to(user.email).some((m) => m.subject.includes('recebido'))).toBe(true));
      await vi.waitFor(() => expect(ctx.mail.to(shop.owner.email).some((m) => m.subject.startsWith('Novo pedido'))).toBe(true));
      for (const mail of [...ctx.mail.to(user.email), ...ctx.mail.to(shop.owner.email)]) expect(`${mail.subject}\n${mail.text}`).not.toMatch(/\bpago\b|estorn|pagamento do pedido/i);

      // Financeiro da loja: simulada, fora de comissão real, líquido e a receber.
      const period = `from=${today()}&to=${today()}`;
      const summary = (await ctx.http.get(`/v1/stores/${shop.store.id}/finance/summary?${period}`).set(auth(shop.owner)).expect(200)).body;
      expect(summary).toMatchObject({ commission: { net: { amount: 0 } }, net: { amount: 0 }, simulated: { orders: 1, gross: { amount: 20_000 }, deliveryFee: { amount: fee }, commission: { amount: 2_000 }, result: { amount: total - 2_000 } } });
      expect(summary.receivable.pending.amount.amount).toBe(0);
      const line = (await ctx.http.get(`/v1/stores/${shop.store.id}/finance/statement?${period}`).set(auth(shop.owner)).expect(200)).body.data[0];
      expect(line).toMatchObject({ settlement: 'direct', commissionSimulated: true, payoutStatus: 'direct', gross: { amount: 20_000 }, commission: { amount: 2_000 }, net: { amount: total - 2_000 } });
      expect((await ctx.http.get(`/v1/stores/${shop.store.id}/finance/statement.csv?${period}`).set(auth(shop.owner)).expect(200)).text).toContain('simulada');

      // Admin: comissão simulada e real separadas; relatório operacional não soma a simulada na receita.
      const report = (await ctx.http.get(`/v1/admin/finance/commissions?${period}&storeId=${shop.store.id}`).set(auth(finance)).expect(200)).body;
      expect(report.totals).toEqual({ simulated: { orders: 1, sales: { amount: 20_000, currency: 'BRL' }, commission: { amount: 2_000, currency: 'BRL' } }, real: { orders: 0, sales: { amount: 0, currency: 'BRL' }, commission: { amount: 0, currency: 'BRL' } } });
      await ctx.http.get(`/v1/admin/finance/commissions?${period}`).set(auth(ops)).expect(403);
      const operations = (await ctx.http.get(`/v1/admin/reports/operations?${period}&storeId=${shop.store.id}`).set(auth(finance)).expect(200)).body;
      expect(operations.revenue.orders).toMatchObject({ commission: { amount: 0 }, deliveryFee: { amount: 0 }, applicationFee: { amount: 0 } });
      expect(operations.revenue.simulated).toEqual({ orders: 1, commission: { amount: 2_000, currency: 'BRL' } });
      expect((await ctx.http.get(`/v1/admin/reports/finance/revenue.csv?${period}&storeId=${shop.store.id}`).set(auth(finance)).expect(200)).text).toContain(';simulada');
      const list = (await ctx.http.get(`/v1/admin/orders?paymentMethod=on_delivery&storeId=${shop.store.id}`).set(auth(ops)).expect(200)).body.data;
      expect(list).toEqual([expect.objectContaining({ id: orderId, settlement: 'direct', paymentMethod: 'on_delivery' })]);
      const adminView = (await ctx.http.get(`/v1/admin/orders/${orderId}`).set(auth(finance)).expect(200)).body;
      expect(adminView).toMatchObject({ payment: null, direct: { deliveryBy: 'store', commissionSimulated: { amount: 2_000 } } });
      expect(adminView.allowedActions).toEqual([]);
    });

    it('retirada com código; telefone do cliente visível para a loja só com o pedido aberto', async () => {
      const shop = await directShop([{ name: 'Tênis', priceCents: 5_000 }]);
      const user = await createCustomer(ctx);
      await addToCart(ctx, user, shop.variants[0]!, 1).expect(200);
      const res = await place(user, undefined);
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      const code = res.body.pickup.code as string;
      expect(code).toMatch(/^\d{4}$/);
      const orderId = res.body.id as string;
      expect((await ctx.http.get(`/v1/stores/${shop.store.id}/orders/${orderId}`).set(auth(shop.owner)).expect(200)).body.customer.phone).not.toBeNull();
      await storeAct(shop, orderId, 'accept').expect(200);
      await storeAct(shop, orderId, 'status', { status: 'ready_for_pickup' }).expect(200);
      const delivered = await storeAct(shop, orderId, 'status', { status: 'delivered', pickupCode: code }).expect(200);
      expect(delivered.body).toMatchObject({ status: 'delivered', customer: { phone: null } });
    });

    it('recusa, cancelamento pelo cliente e silêncio da loja devolvem o estoque sem estorno', async () => {
      const shop = await directShop([{ name: 'Boné', priceCents: 3_000, stock: 9 }]);
      const refused = await newOrder(shop);
      await storeAct(shop, refused.orderId, 'refuse', { reason: 'sem a cor' }).expect(200);
      const cancelled = await newOrder(shop);
      await ctx.http.post(`/v1/orders/${cancelled.orderId}/cancel`).set(auth(cancelled.user)).send({}).expect(200);
      const silent = await newOrder(shop);
      // A varredura trata 50 por vez, do prazo mais antigo: o nosso vai para o começo da fila (o banco é dividido entre os arquivos).
      await ctx.db.update(orders).set({ acceptDeadlineAt: new Date(Date.now() - 365 * 86_400_000) }).where(eq(orders.id, silent.orderId));
      await ordersService.sweep(new Date(Date.now() + 31 * 60_000));
      expect((await orderRow(ctx, silent.orderId)).status).toBe('cancelled');
      expect(await stockOf(shop.variants[0]!)).toMatchObject({ stock: 9, reserved: 0 });
      for (const o of [refused, cancelled, silent]) expect((await customerOrder(o.user, o.orderId)).refund).toBeNull();
      await vi.waitFor(() => expect(ctx.mail.to(refused.user.email).some((m) => m.text.includes('Nada foi cobrado'))).toBe(true));
      // Cancelado não entra na comissão simulada.
      const summary = (await ctx.http.get(`/v1/stores/${shop.store.id}/finance/summary?from=${today()}&to=${today()}`).set(auth(shop.owner)).expect(200)).body;
      expect(summary.simulated).toMatchObject({ orders: 0, commission: { amount: 0 } });
    });

    it('entrega da loja sem resposta: conclui sozinha após o prazo, salvo "não recebi"', async () => {
      const shop = await directShop([{ name: 'Meia', priceCents: 2_000 }]);
      const ok = await newOrder(shop);
      const complaint = await newOrder(shop);
      for (const o of [ok, complaint]) {
        await storeAct(shop, o.orderId, 'accept').expect(200);
        await storeAct(shop, o.orderId, 'status', { status: 'out_for_delivery' }).expect(200);
      }
      await ctx.http.post(`/v1/orders/${complaint.orderId}/not-received`).set(auth(complaint.user)).send({}).expect(202);
      await ordersService.sweep(new Date(Date.now() + 25 * 3_600_000));
      expect((await orderRow(ctx, ok.orderId)).status).toBe('delivered');
      expect((await orderRow(ctx, complaint.orderId)).status).toBe('out_for_delivery');
    });

    it('atraso na entrega da loja: o pedido de cancelamento é respondido pela operação sem corrida', async () => {
      const shop = await directShop([{ name: 'Cinto', priceCents: 2_500, stock: 4 }]);
      const o = await newOrder(shop);
      await storeAct(shop, o.orderId, 'accept').expect(200);
      await storeAct(shop, o.orderId, 'status', { status: 'out_for_delivery' }).expect(200);
      await ctx.db.update(orders).set({ etaToAt: new Date(Date.now() - 60 * 60_000) }).where(eq(orders.id, o.orderId));
      expect((await ctx.http.post(`/v1/orders/${o.orderId}/cancel-late`).set(auth(o.user)).send({}).expect(200)).body.delay.cancelRequest.status).toBe('pending');
      await ctx.http.post(`/v1/admin/orders/${o.orderId}/late-cancel/respond`).set(auth(ops)).send({ action: 'accept' }).expect(200);
      expect(await orderRow(ctx, o.orderId)).toMatchObject({ status: 'cancelled', cancelledBy: 'admin', noShowAt: null });
      expect((await stockOf(shop.variants[0]!)).stock).toBe(4);
    });

    it('loja que não entrega só aceita retirada; cupom não vale no modo direto', async () => {
      const shop = await directShop([{ name: 'Vaso', priceCents: 4_000 }], { acceptsDelivery: false });
      const { user, addressId } = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      await addToCart(ctx, user, shop.variants[0]!, 1).expect(200);
      const cart = (await ctx.http.get(`/v1/cart?addressId=${addressId}`).set(auth(user)).expect(200)).body;
      expect(cart.checkout.blockers).toContain('DELIVERY_UNAVAILABLE');
      const { makeCoupon } = await import('./helpers/orders.js');
      const coupon = await makeCoupon(ctx);
      const applied = await ctx.http.put('/v1/cart/coupon?mode=pickup').set(auth(user)).send({ code: coupon.code });
      expect(applied.status).toBeGreaterThanOrEqual(400);
      expect((await place(user, undefined)).body.summary.discount.amount).toBe(0);
    });
  });

  describe('antiabuso (WB-404)', () => {
    it('e-mail não confirmado não faz pedido', async () => {
      const shop = await directShop([{ name: 'Caneca', priceCents: 2_000 }]);
      const { registerUser } = await import('./helpers/fixtures.js');
      const user = await registerUser(ctx);
      await addToCart(ctx, user, shop.variants[0]!, 1).expect(200);
      expect((await place(user, undefined)).body.code).toBe('EMAIL_UNVERIFIED');
    });

    it('teto de valor aparece na sacola e recusa o pedido', async () => {
      const shop = await directShop([{ name: 'Sofá', priceCents: 100_100 }]);
      const user = await createCustomer(ctx);
      await addToCart(ctx, user, shop.variants[0]!, 1).expect(200);
      const cart = (await ctx.http.get('/v1/cart?mode=pickup').set(auth(user)).expect(200)).body;
      expect(cart.checkout.blockers).toContain('ABOVE_TEST_LIMIT');
      const res = await place(user, undefined);
      expect(res.status).toBe(422);
      expect(res.body).toMatchObject({ code: 'DIRECT_ORDER_LIMIT' });
    });

    it('teto de abertos: por conta (2 simultâneos para 1 vaga), por endereço e por aparelho', async () => {
      await useParam(ctx, 'pedidos_abertos_sem_pagamento_max', 1);
      const shop = await directShop([{ name: 'Copo', priceCents: 2_000, stock: 50 }]);
      const number = uniqueTag(5);
      const first = await customerAt(ctx, shop.origin, { number });
      await addToCart(ctx, first.user, shop.variants[0]!, 1).expect(200);
      const view = await cartView(ctx, first.user, first.addressId);
      const fire = () => ctx.http.post('/v1/orders').set({ ...auth(first.user), 'Idempotency-Key': randomUUID() }).send({ mode: 'delivery', addressId: first.addressId, cartRevision: view.revision, expectedTotalCents: view.totalCents, paymentMethod: 'on_delivery' });
      const both = await Promise.all([fire(), fire()]);
      expect(both.map((r) => r.status).filter((s) => s === 201)).toHaveLength(1);
      expect(await ctx.db.select().from(orders).where(eq(orders.userId, first.user.userId))).toHaveLength(1);

      await addToCart(ctx, first.user, shop.variants[0]!, 1).expect(200);
      const again = await place(first.user, first.addressId);
      expect(again.status).toBe(409);
      expect(again.body).toMatchObject({ code: 'OPEN_ORDER_LIMIT', orderId: both.find((r) => r.status === 201)!.body.id });

      // Outra conta no mesmo CEP e número: bloqueada, sem ver o pedido alheio.
      const neighbour = await customerAt(ctx, shop.origin, { number });
      await addToCart(ctx, neighbour.user, shop.variants[0]!, 1).expect(200);
      const byAddress = await place(neighbour.user, neighbour.addressId);
      expect(byAddress.body.code).toBe('OPEN_ORDER_LIMIT');
      expect(byAddress.body.orderId).toBeUndefined();

      const device = { 'X-Device-Id': `aparelho-${uniqueTag(12)}` };
      const a = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      const b = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      for (const c of [a, b]) await addToCart(ctx, c.user, shop.variants[0]!, 1).expect(200);
      expect((await place(a.user, a.addressId, {}, device)).status).toBe(201);
      expect((await place(b.user, b.addressId, {}, device)).body.code).toBe('OPEN_ORDER_LIMIT');
      await useParam(ctx, 'pedidos_abertos_sem_pagamento_max', 3);
    });

    it('cliente ausente e retirada vencida bloqueiam; só Operação/Super admin desbloqueiam, com motivo', async () => {
      const shop = await directShop([{ name: 'Pote', priceCents: 2_000, stock: 50 }]);
      const customer = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      const one = await newOrder(shop, customer);
      expect((await storeAct(shop, one.orderId, 'cancel', { reason: 'ninguém em casa', customerAbsent: true }).expect(409)).body.code).toBe('CUSTOMER_ABSENT_NOT_APPLICABLE');
      await storeAct(shop, one.orderId, 'accept').expect(200);
      await storeAct(shop, one.orderId, 'status', { status: 'out_for_delivery' }).expect(200);
      // SEC-235: só depois do tempo mínimo desde "saiu".
      await ctx.db.update(orderEvents).set({ at: new Date(Date.now() - 15 * 60_000) }).where(and(eq(orderEvents.orderId, one.orderId), eq(orderEvents.toStatus, 'out_for_delivery')));
      await storeAct(shop, one.orderId, 'cancel', { reason: 'ninguém em casa', customerAbsent: true }).expect(200);

      await addToCart(ctx, customer.user, shop.variants[0]!, 1).expect(200);
      const two = await place(customer.user, undefined);
      expect(two.status, JSON.stringify(two.body)).toBe(201);
      await storeAct(shop, two.body.id, 'accept').expect(200);
      await storeAct(shop, two.body.id, 'status', { status: 'ready_for_pickup' }).expect(200);
      await ordersService.sweep(new Date(Date.now() + 49 * 3_600_000));
      expect(await orderRow(ctx, two.body.id)).toMatchObject({ status: 'cancelled', noShowReason: 'pickup_expired' });

      await addToCart(ctx, customer.user, shop.variants[0]!, 1).expect(200);
      expect((await place(customer.user, customer.addressId)).body.code).toBe('ORDERS_BLOCKED');

      const url = `/v1/admin/users/${customer.user.userId}/direct-orders`;
      const standing = (await ctx.http.get(url).set(auth(support)).expect(200)).body;
      expect(standing).toMatchObject({ blocked: true, limit: 2 });
      expect(standing.occurrences.map((o: { reason: string }) => o.reason).sort()).toEqual(['nobody_home', 'pickup_expired']);
      await ctx.http.post(`${url}/unblock`).set(auth(support)).send({ reason: 'cliente explicou' }).expect(403);
      await ctx.http.post(`${url}/unblock`).set(auth(shop.owner)).send({ reason: 'cliente explicou' }).expect(403);
      await ctx.http.post(`${url}/unblock`).set(auth(ops)).send({}).expect(400);
      expect((await ctx.http.post(`${url}/unblock`).set(auth(ops)).send({ reason: 'cliente explicou' }).expect(200)).body.blocked).toBe(false);
      expect((await place(customer.user, customer.addressId)).status).toBe(201);
    });
  });

  describe('troca e devolução sem dinheiro (WB-403)', () => {
    it('só na loja, sem taxa nem estorno; a devolução concluída reduz a comissão simulada', async () => {
      const shop = await directShop([{ name: 'Jaqueta', priceCents: 10_000, stock: 3 }]);
      const o = await newOrder(shop);
      await deliver(shop, o.user, o.orderId);
      const options = (await ctx.http.get(`/v1/orders/${o.orderId}/exchange-options`).set(auth(o.user)).expect(200)).body;
      expect(options.pickupAvailable).toBe(false);
      expect(options.settlement).toBe('direct');
      expect(validateAgainst('ExchangeOptions', options)).toEqual([]);
      const itemId = options.items[0].orderItemId as string;
      const ask = (method: string) => ctx.http.post(`/v1/orders/${o.orderId}/exchanges`).set({ ...auth(o.user), 'Idempotency-Key': randomUUID() }).send({ orderItemId: itemId, type: 'withdrawal', method });
      expect((await ask('pickup_at_home').expect(422)).body.code).toBe('PICKUP_NOT_AVAILABLE');
      const created = (await ask('drop_at_store').expect(201)).body;
      expect(created.status).toBe('approved');
      expect(created.settlement).toBe('direct');
      expect(validateAgainst('Exchange', created)).toEqual([]);
      const get = async (path: string, who: { accessToken: string }) => (await ctx.http.get(path).set(auth(who)).expect(200)).body;
      expect((await get(`/v1/exchanges/${created.id}`, o.user)).settlement).toBe('direct');
      expect((await get('/v1/exchanges', o.user)).data[0].settlement).toBe('direct');
      expect((await get(`/v1/stores/${shop.store.id}/exchanges`, shop.owner)).data[0].settlement).toBe('direct');
      expect((await get(`/v1/stores/${shop.store.id}/exchanges/${created.id}`, shop.owner)).settlement).toBe('direct');
      expect((await get(`/v1/admin/exchange-requests/${created.id}`, support)).settlement).toBe('direct');
      await ctx.http.post(`/v1/stores/${shop.store.id}/exchanges/${created.id}/receive`).set(auth(shop.owner)).send({ ok: true, code: created.storeCode }).expect(200);
      expect((await orderRow(ctx, o.orderId)).commissionReturnedCents).toBe(1_000);
      expect(await ctx.db.select().from(ledgerTransactions).where(eq(ledgerTransactions.orderId, o.orderId))).toEqual([]);
      const summary = (await ctx.http.get(`/v1/stores/${shop.store.id}/finance/summary?from=${today()}&to=${today()}`).set(auth(shop.owner)).expect(200)).body;
      expect(summary.simulated.commission.amount).toBe(0);
      expect((await ctx.db.select().from(orderEvents).where(eq(orderEvents.orderId, o.orderId)).orderBy(orderEvents.id)).at(-1)!.toStatus).toBe('delivered');
    });
  });

  describe('devolução e o resultado simulado da loja (DEC-161 B2)', () => {
    const period = () => `from=${today()}&to=${today()}`;

    async function returnItem(shop: Shop & { owner: RegisteredUser }, user: RegisteredUser, orderId: string, itemIndex = 0): Promise<void> {
      const options = (await ctx.http.get(`/v1/orders/${orderId}/exchange-options`).set(auth(user)).expect(200)).body;
      const created = (await ctx.http.post(`/v1/orders/${orderId}/exchanges`).set({ ...auth(user), 'Idempotency-Key': randomUUID() }).send({ orderItemId: options.items[itemIndex].orderItemId, type: 'withdrawal', method: 'drop_at_store' }).expect(201)).body;
      await ctx.http.post(`/v1/stores/${shop.store.id}/exchanges/${created.id}/receive`).set(auth(shop.owner)).send({ ok: true, code: created.storeCode }).expect(200);
    }

    async function results(shop: Shop & { owner: RegisteredUser }, orderId: string) {
      const get = (url: string, who: { accessToken: string } = shop.owner) => ctx.http.get(url).set(auth(who)).expect(200);
      const summary = (await get(`/v1/stores/${shop.store.id}/finance/summary?${period()}`)).body;
      const line = (await get(`/v1/stores/${shop.store.id}/finance/statement?${period()}`)).body.data[0];
      const csv = (await get(`/v1/stores/${shop.store.id}/finance/statement.csv?${period()}`)).text.trim().split('\r\n')[1]!.split(';');
      const detail = (await get(`/v1/stores/${shop.store.id}/orders/${orderId}`)).body;
      const revenue = (await get(`/v1/admin/reports/finance/revenue.csv?${period()}&storeId=${shop.store.id}`, finance)).text.trim().split('\r\n')[1]!.split(';');
      const cents = (v: string) => Math.round(Number(v.replace(',', '.')) * 100);
      return { summary: summary.simulated.result.amount as number, statement: line.net.amount as number, statementCsv: cents(csv[7]!), detail: detail.values.storeResult.amount as number, revenueCsv: cents(revenue[12]!) };
    }
    const all = (value: number) => ({ summary: value, statement: value, statementCsv: value, detail: value, revenueCsv: value });

    it('desistência total: o resultado vai a zero, nunca sobe (antes: R$ 95 virava R$ 105)', async () => {
      const shop = await directShop([{ name: 'Casaco', priceCents: 10_000, stock: 3 }]);
      const o = await newOrder(shop);
      await deliver(shop, o.user, o.orderId);
      const total = (await orderRow(ctx, o.orderId)).totalCents;
      expect(await results(shop, o.orderId)).toEqual(all(total - 1_000));
      await returnItem(shop, o.user, o.orderId);
      expect(await results(shop, o.orderId)).toEqual(all(0));
    });

    it('CSV do extrato: vendas + entrega - estornos - comissao = liquido, linha a linha e no total', async () => {
      const shop = await directShop([{ name: 'Manta', priceCents: 6_000, stock: 10 }, { name: 'Fronha', priceCents: 2_000, stock: 10 }]);
      // 1: entregue com devolução parcial; 2: entregue sem devolução; 3: cancelado (não aconteceu).
      const c = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      for (const variant of shop.variants) await addToCart(ctx, c.user, variant, 1).expect(200);
      const first = await place(c.user, c.addressId);
      expect(first.status, JSON.stringify(first.body)).toBe(201);
      await deliver(shop, c.user, first.body.id as string);
      const options = (await ctx.http.get(`/v1/orders/${first.body.id as string}/exchange-options`).set(auth(c.user)).expect(200)).body;
      await returnItem(shop, c.user, first.body.id as string, (options.items as { name: string }[]).findIndex((i) => i.name === 'Fronha'));
      const second = await newOrder(shop);
      await deliver(shop, second.user, second.orderId);
      const third = await newOrder(shop);
      await ctx.http.post(`/v1/orders/${third.orderId}/cancel`).set(auth(third.user)).send({}).expect(200);

      const text = (await ctx.http.get(`/v1/stores/${shop.store.id}/finance/statement.csv?${period()}`).set(auth(shop.owner)).expect(200)).text;
      const [header, ...lines] = text.slice(1).trim().split('\r\n').map((l) => l.split(';'));
      const cents = (row: string[], column: string) => Math.round(Number(row[header!.indexOf(column)]!.replace(',', '.')) * 100);
      const closes = (row: string[]) => cents(row, 'vendas') + cents(row, 'entrega') - cents(row, 'estornos') - cents(row, 'comissao');
      expect(header!.at(-1)).toBe('entrega');
      expect(lines).toHaveLength(3);
      for (const row of lines) expect(cents(row, 'liquido'), row.join(';')).toBe(closes(row));
      const sum = (of: (row: string[]) => number) => lines.reduce((a, row) => a + of(row), 0);
      expect(sum((r) => cents(r, 'liquido'))).toBe(sum(closes));
      // Pedido que não aconteceu não entra nas somas; os entregues mostram a entrega da loja.
      const fee = (await orderRow(ctx, second.orderId)).deliveryFeeCents;
      expect(fee).toBeGreaterThan(0);
      expect(lines.map((r) => cents(r, 'entrega')).sort((a, b) => a - b)).toEqual([0, fee, fee]);
      expect(lines.map((r) => cents(r, 'vendas')).sort((a, b) => a - b)).toEqual([0, 6_000, 8_000]);
    });

    it('pedido aberto ou morto sai zerado em extrato e CSVs; só o entregue conta; nada foi pago no app (BUG-054, BUG-055, WB-417 C4/C5)', async () => {
      const shop = await directShop([{ name: 'Caneca', priceCents: 5_000, stock: 10 }]);
      // Retirada (sem taxa de entrega): 2 entregues, 2 recebidos, 1 cancelado.
      const pickup = async () => {
        const user = await createCustomer(ctx);
        await addToCart(ctx, user, shop.variants[0]!, 1).expect(200);
        const res = await place(user, undefined);
        expect(res.status, JSON.stringify(res.body)).toBe(201);
        return { user, orderId: res.body.id as string, code: res.body.pickup.code as string };
      };
      for (let i = 0; i < 2; i += 1) {
        const o = await pickup();
        await storeAct(shop, o.orderId, 'accept').expect(200);
        await storeAct(shop, o.orderId, 'status', { status: 'ready_for_pickup' }).expect(200);
        await storeAct(shop, o.orderId, 'status', { status: 'delivered', pickupCode: o.code }).expect(200);
      }
      await pickup();
      await pickup();
      const dead = await pickup();
      await ctx.http.post(`/v1/orders/${dead.orderId}/cancel`).set(auth(dead.user)).send({}).expect(200);

      const get = (url: string, who: { accessToken: string } = shop.owner) => ctx.http.get(url).set(auth(who)).expect(200);
      const summary = (await get(`/v1/stores/${shop.store.id}/finance/summary?${period()}`)).body;
      expect(summary.simulated).toMatchObject({ orders: 2, commission: { amount: 1_000 }, result: { amount: 9_000 } });

      // Extrato em JSON (tela): o que não foi entregue aparece, com os valores zerados.
      const data = (await get(`/v1/stores/${shop.store.id}/finance/statement?${period()}&settlement=direct`)).body.data as { orderStatus: string; gross: { amount: number }; commission: { amount: number }; refunds: { amount: number }; net: { amount: number }; deliveryFee: { amount: number } }[];
      expect(data).toHaveLength(5);
      for (const line of data.filter((l) => l.orderStatus !== 'delivered')) expect([line.gross.amount, line.commission.amount, line.refunds.amount, line.net.amount, line.deliveryFee.amount]).toEqual([0, 0, 0, 0, 0]);
      expect(data.reduce((a, l) => a + l.commission.amount, 0)).toBe(1_000);
      expect(data.reduce((a, l) => a + l.net.amount, 0)).toBe(9_000);

      const parse = (text: string) => {
        const [header, ...rows] = text.slice(1).trim().split('\r\n').map((l) => l.split(';'));
        return rows.map((row) => Object.fromEntries(header!.map((h, i) => [h, row[i]!])));
      };
      const cents = (v: string) => Math.round(Number(v.replace(',', '.')) * 100);
      const sum = (rows: Record<string, string>[], column: string) => rows.reduce((a, r) => a + cents(r[column]!), 0);

      const statement = parse((await get(`/v1/stores/${shop.store.id}/finance/statement.csv?${period()}`)).text);
      expect([sum(statement, 'vendas'), sum(statement, 'comissao'), sum(statement, 'liquido')]).toEqual([10_000, 1_000, 9_000]);
      expect(statement.map((r) => r.situacao).sort()).toEqual(['ainda não conta', 'ainda não conta', 'não conta', 'sem repasse (simulado)', 'sem repasse (simulado)']);
      for (const row of statement.filter((r) => r.status_pedido !== 'delivered')) for (const column of ['vendas', 'entrega', 'estornos', 'comissao', 'liquido']) expect(row[column], `${row.status_pedido}.${column}`).toBe('0,00');

      const revenue = parse((await get(`/v1/admin/reports/finance/revenue.csv?${period()}&storeId=${shop.store.id}`, finance)).text);
      expect(Object.keys(revenue[0]!).at(-1)).toBe('situacao');
      expect([sum(revenue, 'bruto'), sum(revenue, 'comissao'), sum(revenue, 'liquido_lojista'), sum(revenue, 'total_pago')]).toEqual([10_000, 1_000, 9_000, 0]);
      expect(revenue.map((r) => r.situacao).sort()).toEqual(['ainda não conta', 'ainda não conta', 'não conta', 'sem repasse (simulado)', 'sem repasse (simulado)']);
      for (const row of revenue) {
        expect(cents(row.bruto!) + cents(row.taxa_entrega!) - cents(row.estornos!) - cents(row.comissao!)).toBe(cents(row.liquido_lojista!));
        for (const column of ['cupom_loja', 'cupom_plataforma', 'taxa_servico', 'application_fee', 'taxa_provedor', 'total_pago']) expect(row[column], column).toBe('0,00');
        if (row.status !== 'delivered') for (const column of ['bruto', 'taxa_entrega', 'estornos', 'comissao', 'liquido_lojista']) expect(row[column], `${row.status}.${column}`).toBe('0,00');
      }

      // Relatório de pedidos (lista e CSV): a mesma regra para a comissão; o valor do pedido (subtotal, total) não muda.
      const ordersCsv = parse((await get(`/v1/admin/reports/orders.csv?${period()}&storeId=${shop.store.id}`, finance)).text);
      expect(Object.keys(ordersCsv[0]!).at(-1)).toBe('situacao');
      expect(sum(ordersCsv, 'comissao')).toBe(1_000);
      expect(sum(ordersCsv, 'total')).toBe(25_000);
      expect(ordersCsv.map((r) => r.situacao).sort()).toEqual(['ainda não conta', 'ainda não conta', 'não conta', 'sem repasse (simulado)', 'sem repasse (simulado)']);
      for (const row of ordersCsv.filter((r) => r.status !== 'delivered')) expect(row.comissao, row.status).toBe('0,00');

      const list = (await get(`/v1/admin/reports/orders?${period()}&storeId=${shop.store.id}`, finance)).body.data as { status: string; commission: { amount: number } }[];
      expect(list.reduce((a, l) => a + l.commission.amount, 0)).toBe(1_000);
      for (const line of list.filter((l) => l.status !== 'delivered')) expect(line.commission.amount, line.status).toBe(0);
    });

    it('devolução de um entre dois itens: sai o valor do item, volta só a comissão dele', async () => {
      const shop = await directShop([{ name: 'Blusa', priceCents: 6_000, stock: 3 }, { name: 'Meia', priceCents: 2_000, stock: 3 }]);
      const c = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      for (const variant of shop.variants) await addToCart(ctx, c.user, variant, 1).expect(200);
      const res = await place(c.user, c.addressId);
      expect(res.status, JSON.stringify(res.body)).toBe(201);
      const orderId = res.body.id as string;
      await deliver(shop, c.user, orderId);
      const before = (await orderRow(ctx, orderId)).totalCents - 800;
      expect(await results(shop, orderId)).toEqual(all(before));
      const options = (await ctx.http.get(`/v1/orders/${orderId}/exchange-options`).set(auth(c.user)).expect(200)).body;
      const index = (options.items as { name: string }[]).findIndex((i) => i.name === 'Meia');
      await returnItem(shop, c.user, orderId, index);
      expect(await results(shop, orderId)).toEqual(all(before - 2_000 + 200));
    });
  });

  describe('sinais para o front (DEC-165)', () => {
    it('a loja pública diz, sem login, que o pagamento no app está desligado (só o booleano)', async () => {
      const shop = await directShop([{ name: 'Sinal', priceCents: 1_000 }]);
      const body = (await ctx.http.get(`/v1/browse/stores/${shop.store.id}`).expect(200)).body;
      expect(body.paymentInApp).toBe(false);
      expect(validateAgainst('BrowseStore', body)).toEqual([]);
      expect(Object.keys(body).filter((k) => /payment|provider|flag/i.test(k))).toEqual(['paymentInApp']);
    });

    it('lista de desbloqueados: os mesmos perfis da lista de bloqueados, todos os desbloqueios, dados mascarados', async () => {
      const shop = await directShop([{ name: 'Moringa', priceCents: 1_000, stock: 20 }]);
      const url = '/v1/admin/direct-orders/unblocked';
      const block = async () => {
        const c = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
        for (let i = 0; i < 2; i += 1) {
          const o = await newOrder(shop, c);
          await ctx.db.update(orders).set({ status: 'cancelled', noShowAt: new Date(), noShowReason: 'nobody_home' }).where(eq(orders.id, o.orderId));
        }
        return c;
      };
      const unblock = (userId: string, admin: TestAdmin, reason: string) => ctx.http.post(`/v1/admin/users/${userId}/direct-orders/unblock`).set(auth(admin)).send({ reason }).expect(200);
      const [first, second] = [await block(), await block()];
      await unblock(first.user.userId, ops, 'falha da loja');
      await unblock(second.user.userId, superAdmin, 'endereço errado no app');
      // Repetir o desbloqueio não cria linha nova.
      await unblock(second.user.userId, superAdmin, 'endereço errado no app');

      for (const who of [support, ops, superAdmin]) {
        const body = (await ctx.http.get(`${url}?limit=50`).set(auth(who)).expect(200)).body;
        expect(validateAgainst('UnblockedCustomerPage', body)).toEqual([]);
        const mine = body.data.filter((u: { userId: string }) => [first.user.userId, second.user.userId].includes(u.userId));
        // Mais recente primeiro.
        expect(mine.map((u: { userId: string }) => u.userId)).toEqual([second.user.userId, first.user.userId]);
        const [stored] = await ctx.db.select().from(users).where(eq(users.id, first.user.userId));
        expect(mine[1]).toMatchObject({ name: maskName(stored!.name), reason: 'falha da loja', waivedOrders: 2, unblockedByName: expect.any(String), unblockedAt: expect.any(String) });
        expect(mine[1].emailMasked).toContain('***@');
        expect(JSON.stringify(mine)).not.toContain(first.user.email);
        expect(Object.keys(mine[1]).sort()).toEqual(['emailMasked', 'id', 'name', 'reason', 'unblockedAt', 'unblockedByName', 'userId', 'waivedOrders']);
      }

      const page1 = (await ctx.http.get(`${url}?limit=1`).set(auth(support)).expect(200)).body;
      const page2 = (await ctx.http.get(`${url}?limit=1&cursor=${page1.nextCursor}`).set(auth(support)).expect(200)).body;
      expect([page1.data[0].userId, page2.data[0].userId]).toEqual([second.user.userId, first.user.userId]);

      await ctx.http.get(url).set(auth(finance)).expect(403);
      await ctx.http.get(url).set(auth(first.user)).expect(403);
      await ctx.http.get(url).set(auth(shop.owner)).expect(403);
      await ctx.http.get(url).expect(401);
      await ctx.http.get(`${url}?limit=51`).set(auth(support)).expect(400);
    });
  });

  describe('pedidos de API da DEC-160 e teto diário (DEC-162)', () => {
    const at = (shop: Shop) => `lat=${shop.origin.lat}&lng=${shop.origin.lng}`;

    it('favorita vem com aberta e nota; com a posição, também distância e entrega', async () => {
      const shop = await directShop([{ name: 'Vela', priceCents: 1_500 }], { ratings: [5, 4, 5] });
      const c = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      await ctx.http.put(`/v1/me/favorites/stores/${shop.store.id}`).set(auth(c.user)).expect(204);
      const list = async (query = '') => (await ctx.http.get(`/v1/me/favorites?kind=store${query}`).set(auth(c.user)).expect(200)).body.data[0].store;
      expect(await list()).toMatchObject({ open: true, opensAt: null, rating: { average: 4.7, count: 3, isNew: false }, pickupEnabled: true, distanceM: null, delivery: null });
      const here = await list(`&${at(shop)}`);
      expect(here.distanceM).toBeGreaterThan(700);
      expect(here.delivery).toMatchObject({ available: true, feeCents: expect.any(Number) });
      expect((await list('&lat=10&lng=10')).delivery).toBeNull();
      await ctx.http.get(`/v1/me/favorites?lat=${shop.origin.lat}`).set(auth(c.user)).expect(400);
    });

    it('busca de lojas por preço e desconto, ordem por desconto; nota no cartão e várias categorias', async () => {
      const [moda, casa, outra] = [await ensureCategory(ctx), await ensureCategory(ctx), await ensureCategory(ctx)];
      const origin = isolatedPoint();
      const storeAt = async (name: string, meters: number, products: { name: string; priceCents: number; promoPriceCents?: number; categoryId: string }[], categoryId: string) =>
        makeStore(ctx, { name, at: await northOf(ctx, origin, meters), payment: false, categoryId, products, ratings: name === 'Dez' ? [5, 5, 5] : [] });
      const cheap = await storeAt('Sem promo', 500, [{ name: 'Barato', priceCents: 2_000, categoryId: moda }], moda);
      const ten = await storeAt('Dez', 700, [{ name: 'Dez off', priceCents: 10_000, promoPriceCents: 9_000, categoryId: casa }], casa);
      const half = await storeAt('Metade', 900, [{ name: 'Meio', priceCents: 40_000, promoPriceCents: 20_000, categoryId: outra }], outra);
      const stores = async (query: string) => ((await ctx.http.get(`/v1/search/stores?lat=${origin.lat}&lng=${origin.lng}&${query}`).expect(200)).body.data as { id: string; maxDiscountPct?: number }[]).map((s) => [s.id, s.maxDiscountPct]);
      expect(await stores('sort=discount')).toEqual([[half.id, 50], [ten.id, 10], [cheap.id, 0]]);
      expect(await stores('promoOnly=true&sort=distance')).toEqual([[ten.id, 10], [half.id, 50]]);
      expect(await stores('minDiscountPct=30')).toEqual([[half.id, 50]]);
      expect(await stores('maxPriceCents=9000&sort=distance')).toEqual([[cheap.id, 0], [ten.id, 10]]);
      expect((await stores('sort=distance')).map(([, pct]) => pct)).toEqual([undefined, undefined, undefined]);
      expect((await stores(`categoryIds=${moda},${outra}&sort=distance`)).map(([id]) => id)).toEqual([cheap.id, half.id]);
      expect((await stores(`categoryIds=${moda}&categoryIds=${casa}&sort=distance`)).map(([id]) => id)).toEqual([cheap.id, ten.id]);
      await ctx.http.get(`/v1/search/stores?lat=${origin.lat}&lng=${origin.lng}&minPriceCents=10&maxPriceCents=5`).expect(400);
      await ctx.http.get(`/v1/search/stores?lat=${origin.lat}&lng=${origin.lng}&categoryIds=abc`).expect(400);
      const cards = (await ctx.http.get(`/v1/search/products?lat=${origin.lat}&lng=${origin.lng}&categoryIds=${casa},${outra}&sort=distance`).expect(200)).body.data;
      expect(cards.map((p: { name: string }) => p.name)).toEqual(['Dez off', 'Meio']);
      expect(cards[0].store.rating).toEqual({ average: 5, count: 3, isNew: false });
    });

    it('pedido do cliente traz settlement e deliveryBy; a lista da loja traz a comissão e o detalhe o percentual', async () => {
      const shop = await directShop([{ name: 'Quadro', priceCents: 8_000 }]);
      const o = await newOrder(shop);
      const mine = { settlement: 'direct', deliveryBy: 'store' };
      expect(await customerOrder(o.user, o.orderId)).toMatchObject(mine);
      expect((await ctx.http.get('/v1/orders').set(auth(o.user)).expect(200)).body.data[0]).toMatchObject(mine);
      const row = (await ctx.http.get(`/v1/stores/${shop.store.id}/orders`).set(auth(shop.owner)).expect(200)).body.data[0];
      expect(row).toMatchObject({ commission: { amount: 800 }, commissionSimulated: true });
      const detail = (await ctx.http.get(`/v1/stores/${shop.store.id}/orders/${o.orderId}`).set(auth(shop.owner)).expect(200)).body;
      expect(detail.values).toMatchObject({ commissionPct: 10, commission: { amount: 800 }, commissionReturned: { amount: 0 }, refunded: { amount: 0 } });
    });

    it('teto diário por conta: cancelar e pedir de novo não zera (429 DAILY_ORDER_LIMIT)', async () => {
      await useParam(ctx, 'pedidos_sem_pagamento_dia_max', 2);
      const shop = await directShop([{ name: 'Sabonete', priceCents: 1_000, stock: 20 }]);
      const c = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      for (let i = 0; i < 2; i += 1) {
        const o = await newOrder(shop, c);
        await ctx.http.post(`/v1/orders/${o.orderId}/cancel`).set(auth(c.user)).send({}).expect(200);
      }
      await addToCart(ctx, c.user, shop.variants[0]!, 1).expect(200);
      const blocked = await place(c.user, c.addressId);
      expect(blocked.status, JSON.stringify(blocked.body)).toBe(429);
      expect(blocked.body.code).toBe('DAILY_ORDER_LIMIT');
      expect(blocked.body.detail).toBe('Você chegou ao limite de pedidos em 24 horas neste teste. Sua sacola continua salva: tente de novo mais tarde.');
      await ctx.db.update(orders).set({ createdAt: new Date(Date.now() - 25 * 3_600_000) }).where(eq(orders.userId, c.user.userId));
      expect((await place(c.user, c.addressId)).status).toBe(201);
      await useParam(ctx, 'pedidos_sem_pagamento_dia_max', 5);
    });

    it('lista de bloqueados: só quem atingiu o limite numa loja, dados mascarados; sai ao desbloquear', async () => {
      const shop = await directShop([{ name: 'Cuia', priceCents: 1_000, stock: 20 }]);
      const c = await customerAt(ctx, shop.origin, { number: uniqueTag(5) });
      const url = '/v1/admin/direct-orders/blocked?limit=50';
      const mine = async () => (await ctx.http.get(url).set(auth(support)).expect(200)).body.data.find((u: { userId: string }) => u.userId === c.user.userId);
      const absent = async () => {
        const o = await newOrder(shop, c);
        await ctx.db.update(orders).set({ status: 'cancelled', noShowAt: new Date(), noShowReason: 'nobody_home' }).where(eq(orders.id, o.orderId));
      };
      await absent();
      expect(await mine()).toBeUndefined();
      await absent();
      const entry = await mine();
      expect(entry).toMatchObject({ blockedStores: [{ storeId: shop.store.id, occurrences: 2 }], reviewRequested: false });
      expect(entry.emailMasked).toContain('***@');
      expect(entry.emailMasked).not.toBe(c.user.email);
      await ctx.http.get(url).set(auth(finance)).expect(403);
      await ctx.http.get(url).set(auth(c.user)).expect(403);
      await ctx.http.get(url).expect(401);
      await ctx.http.post(`/v1/admin/users/${c.user.userId}/direct-orders/unblock`).set(auth(ops)).send({ reason: 'cliente explicou' }).expect(200);
      expect(await mine()).toBeUndefined();
    });

    it('banner sem data de fim e cópia sem reenviar a imagem', async () => {
      const { uploadBannerImage } = await import('./helpers/fixtures.js');
      await ctx.db.update(banners).set({ active: false });
      const imageAssetId = await uploadBannerImage(ctx, ops);
      const body = { title: 'Sem fim', imageAssetId, destinationType: 'none', startsAt: new Date(Date.now() - 60_000).toISOString() };
      const id = (await ctx.http.post('/v1/admin/banners').set(auth(ops)).send(body).expect(201)).body.id as string;
      const find = async (bannerId: string) => (await ctx.http.get('/v1/admin/banners').set(auth(ops)).expect(200)).body.data.find((b: { id: string }) => b.id === bannerId);
      expect(await find(id)).toMatchObject({ openEnded: true, live: true, imageAssetId });
      expect((await ctx.http.get('/v1/banners').expect(200)).body.data.map((b: { id: string }) => b.id)).toContain(id);
      const end = new Date(Date.now() + 86_400_000).toISOString();
      await ctx.http.patch(`/v1/admin/banners/${id}`).set(auth(ops)).send({ endsAt: end }).expect(200);
      await ctx.http.patch(`/v1/admin/banners/${id}`).set(auth(ops)).send({ title: 'Só o título' }).expect(200);
      expect(await find(id)).toMatchObject({ openEnded: false, endsAt: end });
      await ctx.http.patch(`/v1/admin/banners/${id}`).set(auth(ops)).send({ endsAt: null }).expect(200);
      expect(await find(id)).toMatchObject({ openEnded: true });
      const copy = (await ctx.http.post(`/v1/admin/banners/${id}/duplicate`).set(auth(ops)).expect(201)).body;
      expect(await find(copy.id)).toMatchObject({ title: 'Só o título (cópia)', active: false, live: false, imageAssetId, openEnded: true });
      await ctx.http.post(`/v1/admin/banners/${id}/duplicate`).set(auth(support)).expect(403);
      await ctx.http.post(`/v1/admin/banners/${randomUUID()}/duplicate`).set(auth(ops)).expect(404);
    });
  });

  describe('versão do app, banners e filtros (WB-406, 408, 411)', () => {
    it('"Atualize o app": super admin define a mínima; o app abaixo dela é obrigado a atualizar', async () => {
      const get = async (query: string) => (await ctx.http.get(`/v1/config/app-version?${query}`).expect(200)).body;
      expect(await get('platform=android&version=0.1.0')).toMatchObject({ minVersion: null, updateRequired: false, updateAvailable: false });
      const put = (who: TestAdmin, platform: string, body: Record<string, unknown>) => ctx.http.put(`/v1/admin/app-version/${platform}`).set(auth(who)).send(body);
      const body = { minVersion: '1.2.0', latestVersion: '1.10.0', downloadUrl: 'https://play.google.com/apps/testing/br.com.webag.app', reason: 'nova versão do teste' };
      await put(ops, 'android', body).expect(403);
      // SEC-236: a rota exige o 2º fator recente (passado o prazo do login).
      await ctx.db.update(sessions).set({ reauthAt: new Date(Date.now() - 3_600_000) }).where(eq(sessions.userId, superAdmin.userId));
      expect((await put(superAdmin, 'android', body).expect(403)).body.code).toBe('REAUTH_REQUIRED');
      await ctx.http.post('/v1/auth/reauth').set(auth(superAdmin)).send({ totpCode: totpAt(superAdmin.totpSecret!, 1) }).expect(204);
      await put(superAdmin, 'windows', body).expect(404);
      await put(superAdmin, 'android', { ...body, minVersion: '2.0.0' }).expect(400);
      await put(superAdmin, 'android', { ...body, downloadUrl: null }).expect(400);
      await put(superAdmin, 'android', { ...body, downloadUrl: 'http://inseguro.test/a.apk' }).expect(400);
      await put(superAdmin, 'android', body).expect(200);
      expect(await get('platform=android&version=1.1.9')).toMatchObject({ updateRequired: true, updateAvailable: true, downloadUrl: body.downloadUrl });
      expect(await get('platform=android&version=1.9.0')).toMatchObject({ updateRequired: false, updateAvailable: true });
      expect(await get('platform=android&version=lixo')).toMatchObject({ updateRequired: false });
      expect(await get('platform=ios&version=0.0.1')).toMatchObject({ updateRequired: false });
      expect((await ctx.http.get('/v1/admin/app-version').set(auth(support)).expect(200)).body.data).toHaveLength(2);
      await ctx.http.get('/v1/config/app-version').expect(400);
    });

    it('banner acima do limite no ar é recusado (RN-T12)', async () => {
      const { uploadBannerImage } = await import('./helpers/fixtures.js');
      await ctx.db.update(banners).set({ active: false });
      await useParam(ctx, 'banners_ativos_max', 1);
      const imageAssetId = await uploadBannerImage(ctx, ops);
      const body = { title: 'Promo', imageAssetId, destinationType: 'none', startsAt: new Date(Date.now() - 60_000).toISOString(), endsAt: new Date(Date.now() + 86_400_000).toISOString() };
      const first = (await ctx.http.post('/v1/admin/banners').set(auth(ops)).send(body).expect(201)).body;
      expect((await ctx.http.post('/v1/admin/banners').set(auth(ops)).send(body).expect(422)).body.code).toBe('BANNER_LIMIT_REACHED');
      await ctx.http.post('/v1/admin/banners').set(auth(ops)).send({ ...body, active: false }).expect(201);
      await ctx.http.patch(`/v1/admin/banners/${first.id}`).set(auth(ops)).send({ title: 'Promo 2' }).expect(200);
      await ctx.http.delete(`/v1/admin/banners/${first.id}`).set(auth(ops)).expect(204);
      await useParam(ctx, 'banners_ativos_max', 6);
    });

    it('busca por promoção vigente, desconto mínimo e aberta agora', async () => {
      const shop = await directShop([{ name: 'Item Cheio', priceCents: 10_000 }, { name: 'Item Dez', priceCents: 10_000, promoPriceCents: 9_000 }, { name: 'Item Trinta', priceCents: 10_000, promoPriceCents: 7_000 }]);
      const search = async (query: string) => ((await ctx.http.get(`/v1/search/products?lat=${shop.origin.lat}&lng=${shop.origin.lng}&${query}`).expect(200)).body.data as { name: string }[]).map((p) => p.name);
      expect((await search('promoOnly=true&sort=discount'))).toEqual(['Item Trinta', 'Item Dez']);
      expect(await search('minDiscountPct=10&sort=discount')).toEqual(['Item Trinta', 'Item Dez']);
      expect(await search('minDiscountPct=20')).toEqual(['Item Trinta']);
      expect(await search('openNow=true')).toHaveLength(3);
      await ctx.http.get(`/v1/search/stores?lat=${shop.origin.lat}&lng=${shop.origin.lng}&openNow=true`).expect(200);
    });
  });
});
