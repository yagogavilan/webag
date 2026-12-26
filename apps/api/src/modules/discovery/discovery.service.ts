import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq, inArray, or, sql } from 'drizzle-orm';
import { CacheService } from '../../platform/cache/cache.service.js';
import { LocalTtlCache } from '../../platform/cache/local-cache.js';
import { StorefrontCacheService } from '../../platform/cache/storefront-cache.service.js';
import type { Env } from '../../platform/config/env.js';
import { DRIZZLE, type Db } from '../../platform/database/database.module.js';
import { decodeCursor, encodeCursor, parseLimit, type Page } from '../../platform/http/pagination.js';
import { categories } from '../admin/db/schema.js';
import { FeatureFlagsService } from '../admin/index.js';
import { likeEscape, ProductFeedService, type OfferRow, type ProductCard, type ProductSort } from './product-feed.service.js';
import { StoreFeedService, type DiscoveryMode, type FeedStore } from './store-feed.service.js';
import { type GeoPoint, pointKey } from './geo.js';
import { presentEta } from '../logistics/index.js';
import { pgArray } from './sql-array.js';

const SECTION_SIZE = 10;
const BEST_SELLER_DAYS = 30;
const BEST_SELLER_MIN_ORDERS = 5;
const HOME_TTL_SECONDS = 30;
const MIN_QUERY_LENGTH = 2;

export const presentStoreCard = (store: FeedStore) => ({
  id: store.id,
  name: store.name,
  logo: { urls: store.logo ?? {} },
  mainCategoryId: store.mainCategoryId,
  open: store.open,
  opensAt: store.opensAt,
  distanceM: store.distanceM,
  rating: { average: store.ratingAverage, count: store.ratingCount, isNew: store.isNew },
  delivery: store.deliversHere
    ? { available: store.logisticsOpen, unavailableReason: store.logisticsOpen ? null : store.logisticsOpensAt ? ('LOGISTICS_CLOSED' as const) : ('LOGISTICS_PAUSED' as const), logisticsOpensAt: store.logisticsOpen ? null : store.logisticsOpensAt, feeCents: store.feeCents, freeShipping: store.feeCents === 0, freeAboveCents: store.freeAboveCents, minOrderCents: store.minOrderCents, etaMinMinutes: store.etaMinMinutes, etaMaxMinutes: store.etaMaxMinutes, eta: presentEta({ minMinutes: store.etaMinMinutes, maxMinutes: store.etaMaxMinutes }, new Date()) }
    : { available: false, unavailableReason: 'OUT_OF_RANGE' as const, feeCents: null, freeShipping: false, freeAboveCents: store.freeAboveCents, minOrderCents: store.minOrderCents, etaMinMinutes: store.etaMinMinutes, etaMaxMinutes: store.etaMaxMinutes, eta: null },
  pickupEnabled: store.pickupEnabled,
  acceptsExchange: store.acceptsExchange,
});

export const presentProductCard = (product: ProductCard) => ({
  id: product.id,
  name: product.name,
  image: { urls: product.image ?? {} },
  price: { amount: product.priceCents, currency: 'BRL' },
  originalPrice: product.originalPriceCents === null ? null : { amount: product.originalPriceCents, currency: 'BRL' },
  discountPercent: product.discountPercent,
  categoryId: product.categoryId,
  store: { ...product.store, eta: presentEta({ minMinutes: product.store.etaMinMinutes, maxMinutes: product.store.etaMaxMinutes }, new Date()) },
});

export interface StoreSearchFilters {
  q?: string | undefined;
  categoryId?: string | undefined;
  categoryIds?: string[] | undefined;
  /** DEC-160: critérios de PRODUTO: a loja entra se tiver ao menos um produto que atenda a todos. */
  minPriceCents?: number | undefined;
  maxPriceCents?: number | undefined;
  promoOnly?: boolean | undefined;
  minDiscountPct?: number | undefined;
  maxDistanceKm?: number | undefined;
  freeShipping?: boolean | undefined;
  minRating?: number | undefined;
  acceptsExchange?: boolean | undefined;
  openNow?: boolean | undefined;
  sort: 'relevance' | 'distance' | 'rating' | 'fee' | 'eta' | 'discount';
  cursor?: string | undefined;
  limit?: unknown;
}

export interface ProductSearchFilters {
  promoOnly?: boolean | undefined;
  minDiscountPct?: number | undefined;
  q?: string | undefined;
  categoryId?: string | undefined;
  categoryIds?: string[] | undefined;
  minPriceCents?: number | undefined;
  maxPriceCents?: number | undefined;
  maxDistanceKm?: number | undefined;
  freeShipping?: boolean | undefined;
  minRating?: number | undefined;
  acceptsExchange?: boolean | undefined;
  sort: ProductSort;
  cursor?: string | undefined;
  limit?: unknown;
}

/** Home (WB-011, WB-012, WB-036) e busca (WB-013, WB-014) sobre as lojas visíveis no ponto do cliente. */
@Injectable()
export class DiscoveryService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly cache: CacheService,
    private readonly stores: StoreFeedService,
    private readonly products: ProductFeedService,
    private readonly config: ConfigService<Env, true>,
    private readonly flags: FeatureFlagsService,
    storefront: StorefrontCacheService,
  ) {
    // DEC-113: apagar (não vencer) as listas por loja. Só produto retirado/alterado as invalida: loja suspensa/pausada/cidade desativada NÃO precisa, porque a home só
    // lê estas listas das lojas do `feed` (diretório + `home` do Redis, invalidados por esses eventos); o e2e `discovery-cache` prova isso com as listas quentes.
    storefront.register((event) => {
      if (event.scope === 'product') this.offerPool.invalidate();
      if (event.scope === 'takedown' || event.scope === 'all') {
        this.offerPool.invalidate();
        this.bestSellerPool.invalidate();
      }
    });
  }

  /** Ofertas e mais vendidos POR LOJA (não dependem da posição), em memória do processo por `HOME_SECTIONS_TTL_SECONDS`. */
  private readonly offerPool = new LocalTtlCache<Map<string, OfferRow[]>>(2);
  private readonly bestSellerPool = new LocalTtlCache<Map<string, { product_id: string; units: number }[]>>(2);
  private sectionsTtlMs(): number {
    return this.config.get('HOME_SECTIONS_TTL_SECONDS', { infer: true }) * 1000;
  }

  /** Seções da home. Seção sem item vem vazia e o app a oculta (WB-012 C4); `empty` = nenhuma loja visível. */
  async home(point: GeoPoint, mode: DiscoveryMode) {
    const inApp = await this.flags.paymentInApp();
    return this.cache.wrap('home', `${mode}:${inApp ? 'app' : 'direct'}:${pointKey(point)}`, HOME_TTL_SECONDS, async () => {
      const feed = await this.stores.at(point, mode);
      const now = new Date();
      const nearby = [...feed].sort((a, b) => StoreFeedService.byRelevance(a, b)).slice(0, SECTION_SIZE);
      const newest = feed
        .filter((store) => StoreFeedService.isRecent(store, now))
        .sort((a, b) => b.approvedAt.localeCompare(a.approvedAt))
        .slice(0, SECTION_SIZE);
      const offers = mode === 'delivery' ? await this.offers(feed) : [];
      const highlights = await this.highlights(feed, mode, now);
      return {
        mode,
        empty: feed.length === 0,
        /** Destaques fixados pelo admin (WB-115 C4): vêm ANTES dos critérios automáticos; só itens visíveis neste ponto. */
        highlightStores: highlights.stores.map(presentStoreCard),
        highlightProducts: highlights.products.map(presentProductCard),
        nearbyStores: nearby.map(presentStoreCard),
        newStores: newest.map(presentStoreCard),
        offers: offers.map(presentProductCard),
        // Mais vendidos (RN-03, BUG-018): produtos com pelo menos 5 pedidos pagos nos últimos 30 dias nas lojas desta região, por unidades.
        bestSellers: mode === 'delivery' ? (await this.bestSellers(feed)).map(presentProductCard) : [],
        availableCategoryIds: await this.availableCategories(feed),
      };
    });
  }

  /**
   * Ofertas da home: as `SECTION_SIZE` de maior desconto entre as lojas visíveis (desempate: mais perto, depois id). A lista por loja é a mesma para todo
   * mundo e fica em memória; a posição só entra no desempate (mesmo resultado da consulta única por posição, que lia ~3 mil produtos a cada home).
   */
  private async offers(feed: FeedStore[]): Promise<ProductCard[]> {
    if (feed.length === 0) return [];
    const byStore = await this.offerPool.get('offers', this.sectionsTtlMs(), () => this.products.offersByStore(SECTION_SIZE));
    const distance = new Map(feed.map((store) => [store.id, store.distanceM]));
    const rows = feed
      .flatMap((store) => byStore.get(store.id) ?? [])
      .sort((a, b) => b.discount - a.discount || (distance.get(a.store_id) ?? 0) - (distance.get(b.store_id) ?? 0) || (a.id < b.id ? -1 : 1))
      .slice(0, SECTION_SIZE);
    return this.products.cards(rows, new Map(feed.map((store) => [store.id, store])));
  }

  /** Mais vendidos de cada loja (RN-03): unidades pagas (não canceladas) dos últimos 30 dias, só de produto com 5+ pedidos; top `SECTION_SIZE * 3` por loja. */
  private bestSellersByStore(): Promise<Map<string, { product_id: string; units: number }[]>> {
    return this.bestSellerPool.get('best', this.sectionsTtlMs(), async () => {
      const since = new Date(Date.now() - BEST_SELLER_DAYS * 86_400_000);
      const rows = await this.db.execute<{ store_id: string; product_id: string; units: number }>(sql`
        select store_id, product_id, units from (
          select o.store_id, oi.product_id, sum(oi.quantity)::int as units,
                 row_number() over (partition by o.store_id order by sum(oi.quantity) desc, oi.product_id) as rn
            from order_items oi
            join orders o on o.id = oi.order_id
           where o.paid_at >= ${since.toISOString()}::timestamptz
             and o.status not in ('cancelled', 'refused', 'expired', 'awaiting_payment')
           group by o.store_id, oi.product_id
          having count(distinct o.id) >= ${BEST_SELLER_MIN_ORDERS}
        ) t where rn <= ${SECTION_SIZE * 3}`);
      const byStore = new Map<string, { product_id: string; units: number }[]>();
      for (const row of rows.rows) byStore.set(row.store_id, [...(byStore.get(row.store_id) ?? []), { product_id: row.product_id, units: row.units }]);
      return byStore;
    });
  }

  /** RN-03: ranking entre as lojas visíveis no ponto (unidades desc, id): a junção das listas por loja dá o mesmo top-30 da consulta única por posição. */
  private async bestSellers(feed: FeedStore[]): Promise<ProductCard[]> {
    if (feed.length === 0) return [];
    const byStore = await this.bestSellersByStore();
    const ranked = feed
      .flatMap((store) => byStore.get(store.id) ?? [])
      .sort((a, b) => b.units - a.units || (a.product_id < b.product_id ? -1 : 1))
      .slice(0, SECTION_SIZE * 3);
    if (ranked.length === 0) return [];
    const rank = new Map(ranked.map((r, i) => [r.product_id, i]));
    const cards = await this.products.query(feed, { productIds: [...rank.keys()], sort: 'relevance', offset: 0, limit: rank.size });
    return cards.sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0)).slice(0, SECTION_SIZE);
  }

  private async highlights(feed: FeedStore[], mode: DiscoveryMode, now: Date) {
    const rows = await this.db.execute<{ kind: 'store' | 'product'; target_id: string }>(sql`
      select h.kind, h.target_id from home_highlights h
      where h.active and h.starts_at <= ${now.toISOString()}::timestamptz and h.ends_at > ${now.toISOString()}::timestamptz
        and (h.city_id is null or h.city_id = (case h.kind
          when 'store' then (select s.address_city_id from stores s where s.id = h.target_id)
          else (select s.address_city_id from products p join stores s on s.id = p.store_id where p.id = h.target_id) end))
      order by h.position, h.created_at limit 12`);
    const storeIds = rows.rows.filter((r) => r.kind === 'store').map((r) => r.target_id);
    const productIds = rows.rows.filter((r) => r.kind === 'product').map((r) => r.target_id);
    const byId = new Map(feed.map((store) => [store.id, store]));
    const stores = storeIds.map((id) => byId.get(id)).filter((store): store is FeedStore => store !== undefined);
    const products = mode === 'delivery' && productIds.length > 0 ? await this.products.query(feed, { productIds, sort: 'relevance', offset: 0, limit: productIds.length }) : [];
    const rank = new Map(productIds.map((id, index) => [id, index]));
    return { stores, products: [...products].sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0)) };
  }

  /** Categorias com ao menos uma loja visível no ponto, incluindo a categoria-mãe das filhas (WB-011 C4). */
  private async availableCategories(feed: FeedStore[]): Promise<string[]> {
    const ids = [...new Set(feed.flatMap((store) => store.categoryIds))];
    if (ids.length === 0) return [];
    const rows = await this.db.select({ id: categories.id, parentId: categories.parentId }).from(categories).where(and(inArray(categories.id, ids), eq(categories.active, true)));
    return [...new Set(rows.flatMap((row) => (row.parentId ? [row.id, row.parentId] : [row.id])))];
  }

  /** As categorias pedidas (`categoryId` e/ou `categoryIds`, em OU) e as filhas ativas (filtrar por "Moda" inclui "Calçados"); nulo sem filtro. */
  private async categoryScope(filters: { categoryId?: string | undefined; categoryIds?: string[] | undefined }): Promise<string[] | null> {
    const ids = [...new Set([...(filters.categoryId ? [filters.categoryId] : []), ...(filters.categoryIds ?? [])])];
    if (ids.length === 0) return null;
    const rows = await this.db.select({ id: categories.id }).from(categories).where(and(eq(categories.active, true), or(inArray(categories.id, ids), inArray(categories.parentId, ids))));
    return rows.map((row) => row.id);
  }

  /** Filtros comuns de loja (WB-014): distância, entrega grátis, avaliação, aceita troca e categoria (E entre todos). */
  private async eligible(point: GeoPoint, filters: { categoryId?: string | undefined; maxDistanceKm?: number | undefined; freeShipping?: boolean | undefined; minRating?: number | undefined; acceptsExchange?: boolean | undefined; openNow?: boolean | undefined }): Promise<FeedStore[]> {
    let feed = await this.stores.at(point, 'delivery');
    if (filters.maxDistanceKm !== undefined) feed = feed.filter((store) => store.distanceM <= filters.maxDistanceKm! * 1000);
    if (filters.freeShipping) feed = feed.filter((store) => store.feeCents === 0);
    if (filters.minRating !== undefined) feed = feed.filter((store) => store.ratingAverage !== null && store.ratingAverage >= filters.minRating!);
    if (filters.acceptsExchange) feed = feed.filter((store) => store.acceptsExchange);
    if (filters.openNow) feed = feed.filter((store) => store.open);
    return feed;
  }

  async searchStores(point: GeoPoint, filters: StoreSearchFilters): Promise<Page<ReturnType<typeof presentStoreCard> & { maxDiscountPct?: number }>> {
    const limit = parseLimit(filters.limit);
    const offset = decodeCursor<{ o: number }>(filters.cursor)?.o ?? 0;
    let feed = await this.eligible(point, filters);
    const categoryIds = await this.categoryScope(filters);
    if (categoryIds) {
      const scope = new Set(categoryIds);
      feed = feed.filter((store) => store.categoryIds.some((id) => scope.has(id)));
    }
    const byProduct = filters.minPriceCents !== undefined || filters.maxPriceCents !== undefined || filters.promoOnly === true || filters.minDiscountPct !== undefined;
    let discounts: Map<string, number> | null = null;
    if (byProduct || filters.sort === 'discount') {
      // Com categoria, o produto que atende preço/desconto tem de ser dela.
      discounts = await this.products.matchingStores(feed.map((store) => store.id), { categoryIds: byProduct && categoryIds ? categoryIds : undefined, minPriceCents: filters.minPriceCents, maxPriceCents: filters.maxPriceCents, promoOnly: filters.promoOnly || filters.minDiscountPct !== undefined, minDiscountPct: filters.minDiscountPct });
      if (byProduct) feed = feed.filter((store) => discounts!.has(store.id));
    }
    const text = filters.q?.trim();
    const scores = new Map<string, number>();
    if (text) {
      const rows = await this.db.execute<{ id: string; score: number }>(sql`
        select s.id, (case when f_norm(s.name) like f_norm(${likeEscape(text)}) || '%' then 3 when f_norm(s.name) like '%' || f_norm(${likeEscape(text)}) || '%' then 2 else 0 end + word_similarity(f_norm(${text}), f_norm(s.name)))::float8 as score
          from stores s
         where s.id = any(${pgArray(feed.map((store) => store.id), 'uuid')})
           and (f_norm(s.name) like '%' || f_norm(${likeEscape(text)}) || '%' ${text.length >= 4 ? sql`or f_norm(${text}) <% f_norm(s.name)` : sql``})`);
      for (const row of rows.rows) scores.set(row.id, Number(row.score));
      feed = feed.filter((store) => scores.has(store.id));
    }
    const order: Record<StoreSearchFilters['sort'], (a: FeedStore, b: FeedStore) => number> = {
      relevance: (a, b) => (a.open === b.open ? 0 : a.open ? -1 : 1) || (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0) || StoreFeedService.byRelevance(a, b),
      distance: (a, b) => a.distanceM - b.distanceM || a.name.localeCompare(b.name),
      rating: (a, b) => (b.ratingAverage ?? 0) - (a.ratingAverage ?? 0) || a.distanceM - b.distanceM,
      fee: (a, b) => (a.feeCents ?? 0) - (b.feeCents ?? 0) || a.distanceM - b.distanceM,
      eta: (a, b) => a.etaMinMinutes + a.etaMaxMinutes - (b.etaMinMinutes + b.etaMaxMinutes) || a.distanceM - b.distanceM || a.name.localeCompare(b.name),
      discount: (a, b) => (discounts?.get(b.id) ?? 0) - (discounts?.get(a.id) ?? 0) || a.distanceM - b.distanceM || a.name.localeCompare(b.name),
    };
    const sorted = feed.sort(order[filters.sort]);
    const page = sorted.slice(offset, offset + limit);
    const card = (store: FeedStore) => ({ ...presentStoreCard(store), ...(discounts ? { maxDiscountPct: discounts.get(store.id) ?? 0 } : {}) });
    return { data: page.map(card), nextCursor: offset + limit < sorted.length ? encodeCursor({ o: offset + limit }) : null };
  }

  async searchProducts(point: GeoPoint, filters: ProductSearchFilters): Promise<Page<ReturnType<typeof presentProductCard>>> {
    const limit = parseLimit(filters.limit);
    const offset = decodeCursor<{ o: number }>(filters.cursor)?.o ?? 0;
    const feed = await this.eligible(point, filters);
    const categoryIds = (await this.categoryScope(filters)) ?? undefined;
    if (categoryIds && categoryIds.length === 0) return { data: [], nextCursor: null };
    // Busca uma a mais: sobra indica próxima página sem COUNT.
    const rows = await this.products.query(feed, { q: filters.q, categoryIds, minPriceCents: filters.minPriceCents, maxPriceCents: filters.maxPriceCents, promoOnly: filters.promoOnly || filters.minDiscountPct !== undefined, minDiscountPct: filters.minDiscountPct, sort: filters.sort, offset, limit: limit + 1 });
    return { data: rows.slice(0, limit).map(presentProductCard), nextCursor: rows.length > limit ? encodeCursor({ o: offset + limit }) : null };
  }

  /** Sugestões após 2 caracteres (WB-013 C4): até 5 de cada tipo, só do que o cliente alcança. */
  async suggestions(point: GeoPoint, q: string) {
    const text = q.trim();
    if (text.length < MIN_QUERY_LENGTH) return { products: [], stores: [], categories: [] };
    const feed = await this.stores.at(point, 'delivery');
    const [productRows, categoryRows] = await Promise.all([
      this.products.query(feed, { q: text, sort: 'relevance', offset: 0, limit: 5 }),
      this.db.select({ id: categories.id, name: categories.name }).from(categories).where(and(eq(categories.active, true), sql`f_norm(${categories.name}) like '%' || f_norm(${likeEscape(text)}) || '%'`)).limit(5),
    ]);
    const needle = text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    const strip = (value: string): string => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    return {
      products: productRows.map((product) => ({ id: product.id, name: product.name })),
      stores: feed.filter((store) => strip(store.name).includes(needle)).slice(0, 5).map((store) => ({ id: store.id, name: store.name })),
      categories: categoryRows,
    };
  }
}
