import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { banners, products, promoPages, stores } from '../src/platform/database/schema.js';
import { bearer, createTestApp, uniqueTag, type TestContext } from './helpers/app.js';
import { isolatedPoint, makeStore, northOf } from './helpers/discovery.js';
import { createAdmin, ensureCity, uploadBannerImage, type TestAdmin } from './helpers/fixtures.js';

/** v1.2 leva B (WB-412 e destino dos banners): página de promoção montada pelo admin. */
describe('v1.2: páginas de promoção', () => {
  let ctx: TestContext;
  let ops: TestAdmin;
  let support: TestAdmin;
  let imageAssetId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    await ensureCity(ctx, 'Francisco Morato');
    [ops, support] = [await createAdmin(ctx, 'operations'), await createAdmin(ctx, 'support')];
    imageAssetId = await uploadBannerImage(ctx, ops);
  });
  afterAll(async () => {
    await ctx.db.update(banners).set({ active: false });
    await ctx.close();
  });

  const auth = (who: { accessToken: string }) => bearer(who.accessToken);
  const shop = async (specs: { name: string; priceCents: number; promoPriceCents?: number; stock?: number }[]) =>
    makeStore(ctx, { name: `Loja Promo ${uniqueTag(6)}`, at: await northOf(ctx, isolatedPoint(), 500), products: specs });
  const window = () => ({ startsAt: new Date(Date.now() - 60_000).toISOString(), endsAt: new Date(Date.now() + 86_400_000).toISOString() });
  const create = (body: Record<string, unknown>, who: TestAdmin = ops) => ctx.http.post('/v1/admin/promo-pages').set(auth(who)).send({ title: 'Semana do jeans', imageAssetId, ...window(), ...body });
  const live = async () => ((await ctx.http.get('/v1/banners').expect(200)).body.data as { id: string }[]).map((b) => b.id);
  const banner = (body: Record<string, unknown>) => ctx.http.post('/v1/admin/banners').set(auth(ops)).send({ title: 'Banner', imageAssetId, ...window(), ...body });

  it('o admin monta a página com produtos e lojas na ordem, com o preço vigente; o banner aponta para ela', async () => {
    const one = await shop([{ name: 'Calça', priceCents: 10_000, promoPriceCents: 7_000 }, { name: 'Esgotada', priceCents: 5_000, stock: 0 }]);
    const two = await shop([{ name: 'Saia', priceCents: 4_000 }]);
    const items = [{ type: 'store', id: two.id }, { type: 'product', id: one.productIds[0] }, { type: 'product', id: one.productIds[1] }];
    await create({ items }, support).expect(403);
    await create({ items: [] }).expect(400);
    await create({ items, title: 'x'.repeat(41) }).expect(400);
    await create({ items, text: 'x'.repeat(201) }).expect(400);
    await create({ items, endsAt: new Date(Date.now() - 120_000).toISOString() }).expect(400);
    await create({ items: [{ type: 'product', id: randomUUID() }] }).expect(400);
    await create({ items: [items[0], items[0]] }).expect(400);
    await create({ items: Array.from({ length: 21 }, () => ({ type: 'store', id: randomUUID() })) }).expect(400);

    const page = (await create({ items, text: 'Peças escolhidas' }).expect(201)).body;
    expect(page).toMatchObject({ live: true, items: [{ id: two.id, available: true }, { id: one.productIds[0], available: true }, { id: one.productIds[1], available: false }] });
    const seen = (await ctx.http.get(`/v1/promo-pages/${page.id}`).expect(200)).body;
    expect(seen).toMatchObject({
      title: 'Semana do jeans',
      text: 'Peças escolhidas',
      items: [
        { type: 'store', id: two.id, price: null },
        { type: 'product', id: one.productIds[0], price: { amount: 7_000 }, originalPrice: { amount: 10_000 }, discountPercent: 30, storeId: one.id },
      ],
    });
    expect(seen.items).toHaveLength(2);
    expect((await ctx.http.get('/v1/admin/promo-pages').set(auth(support)).expect(200)).body.data.map((p: { id: string }) => p.id)).toContain(page.id);

    await ctx.db.update(banners).set({ active: false });
    await banner({ destinationType: 'promo', destinationId: randomUUID() }).expect(400);
    const linked = (await banner({ destinationType: 'promo', destinationId: page.id }).expect(201)).body;
    expect(linked.destination).toEqual({ type: 'promo', id: page.id, code: null });
    expect(await live()).toContain(linked.id);

    // Loja suspensa some; sem nenhum item a página continua publicada (200, lista vazia) e o banner sai do carrossel (WB-412 C4).
    await ctx.db.update(stores).set({ status: 'suspended' }).where(eq(stores.id, two.id));
    expect((await ctx.http.get(`/v1/promo-pages/${page.id}`).expect(200)).body.items).toHaveLength(1);
    await ctx.db.update(products).set({ status: 'paused' }).where(eq(products.id, one.productIds[0]!));
    const empty = await ctx.http.get(`/v1/promo-pages/${page.id}`).expect(200);
    expect(empty.body).toMatchObject({ id: page.id, title: 'Semana do jeans', items: [] });
    await ctx.http.patch(`/v1/admin/promo-pages/${page.id}`).set(auth(ops)).send({ text: 'ainda' }).expect(200); // edita o carrossel junto (cache)
    expect(await live()).not.toContain(linked.id);

    await ctx.db.update(products).set({ status: 'active' }).where(eq(products.id, one.productIds[0]!));
    await ctx.http.patch(`/v1/admin/promo-pages/${page.id}`).set(auth(ops)).send({ items: [{ type: 'product', id: one.productIds[0] }] }).expect(200);
    expect(await live()).toContain(linked.id);
    // Despublicada, ainda não começou ou encerrada: 410, com ou sem item.
    const goneNow = async () => expect((await ctx.http.get(`/v1/promo-pages/${page.id}`).expect(410)).body).toMatchObject({ code: 'PROMO_ENDED', detail: 'Essa promoção acabou.' });
    await ctx.db.update(promoPages).set({ active: false }).where(eq(promoPages.id, page.id));
    await goneNow();
    await ctx.db.update(promoPages).set({ active: true, startsAt: new Date(Date.now() + 3_600_000), endsAt: null }).where(eq(promoPages.id, page.id));
    await goneNow();
    await ctx.db.update(promoPages).set({ startsAt: new Date(Date.now() - 7_200_000), endsAt: new Date(Date.now() - 3_600_000) }).where(eq(promoPages.id, page.id));
    await goneNow();
    await banner({ destinationType: 'promo', destinationId: page.id }).expect(400);
    await ctx.http.delete(`/v1/admin/promo-pages/${page.id}`).set(auth(ops)).expect(204);
    await ctx.http.get(`/v1/promo-pages/${page.id}`).expect(404);
  });

  it('destino `campaign` abre uma lista automática; loja suspensa some do carrossel; até 6 banners no ar', async () => {
    await ctx.db.update(banners).set({ active: false });
    await banner({ destinationType: 'campaign' }).expect(400);
    await banner({ destinationType: 'campaign', destinationCode: 'qualquer' }).expect(400);
    const campaign = (await banner({ destinationType: 'campaign', destinationCode: 'top_discounts' }).expect(201)).body;
    expect(campaign.destination).toEqual({ type: 'campaign', id: null, code: 'top_discounts' });
    const store = await shop([{ name: 'Item', priceCents: 1_000 }]);
    const toStore = (await banner({ destinationType: 'store', destinationId: store.id }).expect(201)).body;
    for (let i = 0; i < 4; i++) await banner({ destinationType: 'none' }).expect(201);
    expect((await banner({ destinationType: 'none' }).expect(422)).body.code).toBe('BANNER_LIMIT_REACHED');
    expect(await live()).toHaveLength(6);
    await ctx.db.update(stores).set({ status: 'suspended' }).where(eq(stores.id, store.id));
    await ctx.http.patch(`/v1/admin/banners/${campaign.id}`).set(auth(ops)).send({ position: 1 }).expect(200); // zera o cache público
    const after = await live();
    expect(after).toContain(campaign.id);
    expect(after).not.toContain(toStore.id);
  });
});
