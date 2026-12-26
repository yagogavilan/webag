import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { RequestContext } from '../../platform/auth/decorators.js';
import { DRIZZLE, type Db, type DbOrTx } from '../../platform/database/database.module.js';
import { CacheService } from '../../platform/cache/cache.service.js';
import { AppError, errors } from '../../platform/http/app-error.js';
import { decodeCursor, encodeCursor, parseLimit, timestampCursorBefore, timestampOrderDesc } from '../../platform/http/pagination.js';
import { AuditService, FeatureFlagsService } from '../admin/index.js';
import { cities } from '../admin/db/schema.js';
import { effectivePrice } from '../catalog/domain/price.js';
import { productImages, products } from '../catalog/db/schema.js';
import { MediaService, type MediaAsset } from '../media/index.js';
import { mediaAssets } from '../media/db/schema.js';
import { stores } from '../stores/db/schema.js';
import { paymentReady } from '../stores/payment-ready.sql.js';
import { promoPageItems, promoPages } from './db/schema.js';
import { pgArray } from './sql-array.js';

export const PROMO_MAX_PRODUCTS = 50;
export const PROMO_MAX_STORES = 20;

export interface PromoItemRef {
  type: 'store' | 'product';
  id: string;
}

export interface PromoPageInput {
  title: string;
  text?: string | undefined;
  imageAssetId: string;
  cityId?: string | null | undefined;
  startsAt: Date;
  endsAt?: Date | null | undefined;
  active?: boolean | undefined;
  items: PromoItemRef[];
}

type PageRow = typeof promoPages.$inferSelect;
type ItemRow = typeof promoPageItems.$inferSelect;
interface PublicItem {
  type: 'store' | 'product';
  id: string;
  name: string;
  image: { urls: Record<string, string> };
  price: { amount: number; currency: 'BRL' } | null;
  originalPrice: { amount: number; currency: 'BRL' } | null;
  discountPercent: number | null;
  storeId: string;
  storeName: string;
}
const money = (amount: number) => ({ amount, currency: 'BRL' as const });
const ended = () => errors.gone('PROMO_ENDED', 'Essa promoção acabou', 'Essa promoção acabou.');

/**
 * WB-412: página de promoção (imagem, texto e lojas/produtos escolhidos). Não muda preço (RN-T11): mostra o vigente. Item esgotado,
 * pausado, removido ou de loja indisponível some; sem nenhum item, a página responde com a lista vazia (e o banner sai do carrossel).
 * 410 só para despublicada ou fora do período (WB-412 C4).
 */
@Injectable()
export class PromoPagesService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly media: MediaService,
    private readonly audit: AuditService,
    private readonly flags: FeatureFlagsService,
    private readonly cache: CacheService,
  ) {}

  private image(asset: MediaAsset | null | undefined) {
    return { urls: (asset ? this.media.publicVariants(asset) : null) ?? {} };
  }

  // ------------------------------------------------------------ disponibilidade

  /** Produtos à venda agora (mesma regra da vitrine: ativo, sem moderação, com estoque, de loja aprovada que pode receber). */
  private async availableProducts(ids: string[]) {
    if (ids.length === 0) return [];
    const inApp = await this.flags.paymentInApp();
    const res = await this.db.execute<{ id: string; name: string; store_id: string; store_name: string; base_price_cents: number; promo_price_cents: number | null; promo_starts_at: Date | null; promo_ends_at: Date | null }>(sql`
      select p.id, p.name, p.store_id, s.name as store_name, p.base_price_cents, p.promo_price_cents, p.promo_starts_at, p.promo_ends_at
        from products p join stores s on s.id = p.store_id
       where p.id = any(${pgArray(ids, 'uuid')}) and p.status = 'active' and p.moderation_status in ('ok', 'review') and p.base_price_cents is not null
         and exists (select 1 from product_variants v where v.product_id = p.id and v.active and v.stock - v.reserved > 0)
         and s.status = 'approved' and ${paymentReady(sql`s.id`, inApp)}`);
    return res.rows;
  }

  private async availableStores(ids: string[]) {
    if (ids.length === 0) return [];
    const inApp = await this.flags.paymentInApp();
    const res = await this.db.execute<{ id: string; name: string; logo_asset_id: string | null; main_category_id: string | null }>(sql`
      select s.id, s.name, s.logo_asset_id, s.main_category_id from stores s
       where s.id = any(${pgArray(ids, 'uuid')}) and s.status = 'approved' and ${paymentReady(sql`s.id`, inApp)}
         and exists (select 1 from products p where p.store_id = s.id and p.status = 'active' and p.moderation_status in ('ok', 'review'))`);
    return res.rows;
  }

  /** Páginas vigentes com 1+ item disponível (o que o carrossel pode apontar). */
  async liveWithItems(pageIds: string[], cityId?: string): Promise<Set<string>> {
    if (pageIds.length === 0) return new Set();
    const now = new Date();
    const pages = await this.db.select().from(promoPages).where(inArray(promoPages.id, pageIds));
    const live = pages.filter((p) => this.isLive(p, now) && (!cityId || !p.cityId || p.cityId === cityId));
    if (live.length === 0) return new Set();
    const items = await this.db.select().from(promoPageItems).where(inArray(promoPageItems.pageId, live.map((p) => p.id)));
    const [okProducts, okStores] = await Promise.all([this.availableProducts(items.flatMap((i) => (i.productId ? [i.productId] : []))), this.availableStores(items.flatMap((i) => (i.storeId ? [i.storeId] : [])))]);
    const available = new Set([...okProducts.map((p) => p.id), ...okStores.map((s) => s.id)]);
    return new Set(items.filter((i) => available.has((i.productId ?? i.storeId)!)).map((i) => i.pageId));
  }

  private isLive(page: PageRow, now: Date): boolean {
    return page.active && page.startsAt <= now && (page.endsAt === null || page.endsAt > now);
  }

  // -------------------------------------------------------------------- público

  async publicPage(pageId: string) {
    const [row] = await this.db.select({ page: promoPages, asset: mediaAssets }).from(promoPages).innerJoin(mediaAssets, eq(mediaAssets.id, promoPages.imageAssetId)).where(eq(promoPages.id, pageId));
    if (!row) throw errors.notFound('Promoção não encontrada.');
    if (!this.isLive(row.page, new Date())) throw ended();
    const items = await this.db.select().from(promoPageItems).where(eq(promoPageItems.pageId, pageId)).orderBy(asc(promoPageItems.position));
    const [okProducts, okStores] = await Promise.all([this.availableProducts(items.flatMap((i) => (i.productId ? [i.productId] : []))), this.availableStores(items.flatMap((i) => (i.storeId ? [i.storeId] : [])))]);
    const productById = new Map(okProducts.map((p) => [p.id, p]));
    const storeById = new Map(okStores.map((s) => [s.id, s]));
    const covers = await this.covers(okProducts.map((p) => p.id));
    const logoIds = okStores.flatMap((s) => (s.logo_asset_id ? [s.logo_asset_id] : []));
    const logos = new Map((logoIds.length ? await this.db.select().from(mediaAssets).where(inArray(mediaAssets.id, logoIds)) : []).map((a) => [a.id, a]));
    const now = new Date();
    const date = (v: Date | null) => (v ? new Date(v) : null);
    const data = items.flatMap((item): PublicItem[] => {
      if (item.productId) {
        const p = productById.get(item.productId);
        if (!p) return [];
        const price = effectivePrice(p.base_price_cents, null, { promoPriceCents: p.promo_price_cents, promoStartsAt: date(p.promo_starts_at), promoEndsAt: date(p.promo_ends_at) }, now);
        return [{ type: 'product', id: p.id, name: p.name, image: { urls: covers.get(p.id) ?? {} }, price: money(price.priceCents), originalPrice: price.originalCents === null ? null : money(price.originalCents), discountPercent: price.discountPct, storeId: p.store_id, storeName: p.store_name }];
      }
      const s = storeById.get(item.storeId!);
      if (!s) return [];
      return [{ type: 'store', id: s.id, name: s.name, image: this.image(s.logo_asset_id ? logos.get(s.logo_asset_id) : null), price: null, originalPrice: null, discountPercent: null, storeId: s.id, storeName: s.name }];
    });
    return { id: row.page.id, title: row.page.title, text: row.page.text, image: this.image(row.asset), endsAt: row.page.endsAt?.toISOString() ?? null, items: data };
  }

  private async covers(productIds: string[]): Promise<Map<string, Record<string, string>>> {
    const map = new Map<string, Record<string, string>>();
    if (productIds.length === 0) return map;
    const rows = await this.db.select({ productId: productImages.productId, asset: mediaAssets }).from(productImages).innerJoin(mediaAssets, eq(mediaAssets.id, productImages.assetId)).where(and(inArray(productImages.productId, productIds), eq(productImages.position, 0)));
    for (const row of rows) map.set(row.productId, this.media.publicVariants(row.asset) ?? {});
    return map;
  }

  // ---------------------------------------------------------------------- admin

  private async adminView(page: PageRow, items: ItemRow[], asset: MediaAsset | null) {
    const productIds = items.flatMap((i) => (i.productId ? [i.productId] : []));
    const storeIds = items.flatMap((i) => (i.storeId ? [i.storeId] : []));
    const [okProducts, okStores, productNames, storeNames] = await Promise.all([
      this.availableProducts(productIds),
      this.availableStores(storeIds),
      productIds.length ? this.db.select({ id: products.id, name: products.name }).from(products).where(inArray(products.id, productIds)) : [],
      storeIds.length ? this.db.select({ id: stores.id, name: stores.name }).from(stores).where(inArray(stores.id, storeIds)) : [],
    ]);
    const available = new Set([...okProducts.map((p) => p.id), ...okStores.map((s) => s.id)]);
    const names = new Map([...productNames, ...storeNames].map((r) => [r.id, r.name ?? '']));
    const now = new Date();
    return {
      id: page.id,
      title: page.title,
      text: page.text,
      imageAssetId: page.imageAssetId,
      image: this.image(asset),
      cityId: page.cityId,
      startsAt: page.startsAt.toISOString(),
      endsAt: page.endsAt?.toISOString() ?? null,
      active: page.active,
      live: this.isLive(page, now) && available.size > 0,
      items: [...items]
        .sort((a, b) => a.position - b.position)
        .map((i) => ({ type: i.productId ? ('product' as const) : ('store' as const), id: (i.productId ?? i.storeId)!, name: names.get((i.productId ?? i.storeId)!) ?? '', available: available.has((i.productId ?? i.storeId)!) })),
    };
  }

  async listAdmin(query: { cursor?: string | undefined; limit?: string | undefined }) {
    const limit = parseLimit(query.limit);
    const cursor = decodeCursor<{ at: string; id: string }>(query.cursor);
    const rows = await this.db
      .select({ page: promoPages, asset: mediaAssets })
      .from(promoPages)
      .innerJoin(mediaAssets, eq(mediaAssets.id, promoPages.imageAssetId))
      .where(timestampCursorBefore(promoPages.createdAt, promoPages.id, cursor))
      .orderBy(...timestampOrderDesc(promoPages.createdAt, promoPages.id))
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    const items = page.length ? await this.db.select().from(promoPageItems).where(inArray(promoPageItems.pageId, page.map((r) => r.page.id))) : [];
    const data = await Promise.all(page.map((r) => this.adminView(r.page, items.filter((i) => i.pageId === r.page.id), r.asset)));
    const last = page.at(-1);
    return { data, nextCursor: rows.length > limit && last ? encodeCursor({ at: last.page.createdAt.toISOString(), id: last.page.id }) : null };
  }

  async getAdmin(pageId: string) {
    const [row] = await this.db.select({ page: promoPages, asset: mediaAssets }).from(promoPages).innerJoin(mediaAssets, eq(mediaAssets.id, promoPages.imageAssetId)).where(eq(promoPages.id, pageId));
    if (!row) throw errors.notFound('Página não encontrada.');
    const items = await this.db.select().from(promoPageItems).where(eq(promoPageItems.pageId, pageId));
    return this.adminView(row.page, items, row.asset);
  }

  private async validate(exec: DbOrTx, input: PromoPageInput): Promise<void> {
    await this.media.requireReadyBanner(input.imageAssetId);
    const bad = (field: string, message: string) => errors.validation([{ field, message }]);
    if (input.endsAt && input.endsAt <= input.startsAt) throw bad('endsAt', 'O fim precisa ser depois do começo.');
    if (input.cityId) {
      const [city] = await exec.select({ id: cities.id }).from(cities).where(eq(cities.id, input.cityId));
      if (!city) throw bad('cityId', 'Cidade não encontrada.');
    }
    const productIds = input.items.filter((i) => i.type === 'product').map((i) => i.id);
    const storeIds = input.items.filter((i) => i.type === 'store').map((i) => i.id);
    if (input.items.length === 0) throw bad('items', 'Escolha pelo menos 1 produto ou loja.');
    if (productIds.length > PROMO_MAX_PRODUCTS || storeIds.length > PROMO_MAX_STORES) throw bad('items', `Cabem até ${PROMO_MAX_PRODUCTS} produtos e ${PROMO_MAX_STORES} lojas.`);
    if (new Set(input.items.map((i) => `${i.type}:${i.id}`)).size !== input.items.length) throw bad('items', 'Há item repetido.');
    const [foundProducts, foundStores] = await Promise.all([
      productIds.length ? exec.select({ id: products.id }).from(products).where(inArray(products.id, productIds)) : [],
      storeIds.length ? exec.select({ id: stores.id }).from(stores).where(inArray(stores.id, storeIds)) : [],
    ]);
    if (foundProducts.length !== productIds.length || foundStores.length !== storeIds.length) throw bad('items', 'Um dos itens não existe mais.');
  }

  private values(input: PromoPageInput) {
    return { title: input.title, text: input.text ?? '', imageAssetId: input.imageAssetId, cityId: input.cityId ?? null, startsAt: input.startsAt, endsAt: input.endsAt ?? null, active: input.active ?? true };
  }

  private async replaceItems(exec: DbOrTx, pageId: string, items: PromoItemRef[]): Promise<void> {
    await exec.delete(promoPageItems).where(eq(promoPageItems.pageId, pageId));
    await exec.insert(promoPageItems).values(items.map((item, position) => ({ pageId, position, productId: item.type === 'product' ? item.id : null, storeId: item.type === 'store' ? item.id : null })));
  }

  async create(input: PromoPageInput, ctx: RequestContext) {
    await this.validate(this.db, input);
    const id = await this.db.transaction(async (tx) => {
      const [row] = await tx.insert(promoPages).values({ ...this.values(input), createdBy: ctx.principal?.userId ?? null }).returning();
      if (!row) throw new Error('Página não criada');
      await this.replaceItems(tx, row.id, input.items);
      await this.audit.record(tx, ctx, { action: 'promo_page.create', targetType: 'promo_page', targetId: row.id, after: { ...this.values(input), items: input.items } });
      return row.id;
    });
    await this.cache.bump('banners'); // o carrossel esconde promoção sem item ou encerrada
    return this.getAdmin(id);
  }

  async update(pageId: string, patch: Partial<PromoPageInput>, ctx: RequestContext) {
    await this.db.transaction(async (tx) => {
      const [before] = await tx.select().from(promoPages).where(eq(promoPages.id, pageId)).for('update');
      if (!before) throw errors.notFound('Página não encontrada.');
      const current = await tx.select().from(promoPageItems).where(eq(promoPageItems.pageId, pageId)).orderBy(asc(promoPageItems.position));
      const beforeItems = current.map((i): PromoItemRef => ({ type: i.productId ? 'product' : 'store', id: (i.productId ?? i.storeId)! }));
      const merged: PromoPageInput = {
        title: patch.title ?? before.title,
        text: patch.text ?? before.text,
        imageAssetId: patch.imageAssetId ?? before.imageAssetId,
        cityId: patch.cityId === undefined ? before.cityId : patch.cityId,
        startsAt: patch.startsAt ?? before.startsAt,
        endsAt: patch.endsAt === undefined ? before.endsAt : patch.endsAt,
        active: patch.active ?? before.active,
        items: patch.items ?? beforeItems,
      };
      // Sem itens novos, só o que mudou é conferido: um item apagado depois não impede pausar a página.
      if (patch.items || patch.imageAssetId || patch.startsAt || patch.endsAt !== undefined || patch.cityId !== undefined) await this.validate(tx, merged);
      await tx.update(promoPages).set({ ...this.values(merged), updatedAt: new Date() }).where(eq(promoPages.id, pageId));
      if (patch.items) await this.replaceItems(tx, pageId, patch.items);
      await this.audit.record(tx, ctx, { action: 'promo_page.update', targetType: 'promo_page', targetId: pageId, before: { ...before, items: beforeItems }, after: { ...this.values(merged), items: merged.items } });
    });
    await this.cache.bump('banners');
    return this.getAdmin(pageId);
  }

  async remove(pageId: string, ctx: RequestContext): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [gone] = await tx.delete(promoPages).where(eq(promoPages.id, pageId)).returning();
      if (!gone) throw errors.notFound('Página não encontrada.');
      await this.audit.record(tx, ctx, { action: 'promo_page.delete', targetType: 'promo_page', targetId: pageId, before: { ...gone } });
    });
    await this.cache.bump('banners');
  }

  /** Para o banner apontar: a página existe (e não está vencida). */
  async assertLinkable(pageId: string): Promise<void> {
    const [page] = await this.db.select().from(promoPages).where(eq(promoPages.id, pageId));
    if (!page) throw errors.validation([{ field: 'destinationId', message: 'Destino não encontrado.' }]);
    if (page.endsAt && page.endsAt <= new Date()) throw new AppError(400, 'VALIDATION_FAILED', 'Dados inválidos', { errors: [{ field: 'destinationId', message: 'Essa promoção já acabou. Escolha outro destino.' }] });
  }
}
