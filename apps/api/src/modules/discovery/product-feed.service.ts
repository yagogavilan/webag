import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import { DRIZZLE, type Db } from '../../platform/database/database.module.js';
import { effectivePrice } from '../catalog/domain/price.js';
import { productImages } from '../catalog/db/schema.js';
import { MediaService } from '../media/index.js';
import { mediaAssets } from '../media/db/schema.js';
import { pgArray } from './sql-array.js';
import type { FeedStore } from './store-feed.service.js';

export type ProductSort = 'relevance' | 'price_asc' | 'distance' | 'rating' | 'discount';

export interface ProductQuery {
  q?: string | undefined;
  categoryIds?: string[] | undefined;
  minPriceCents?: number | undefined;
  maxPriceCents?: number | undefined;
  promoOnly?: boolean | undefined;
  /** Desconto mínimo, em %, da promoção vigente. */
  minDiscountPct?: number | undefined;
  /** Só estes produtos (destaques da Início). */
  productIds?: string[] | undefined;
  sort: ProductSort;
  offset: number;
  limit: number;
}

export interface ProductRow extends Record<string, unknown> {
  id: string;
  name: string;
  store_id: string;
  category_id: string | null;
  base_price_cents: number;
  promo_price_cents: number | null;
  promo_starts_at: Date | null;
  promo_ends_at: Date | null;
}

/** Linha de oferta: a linha do produto + o desconto em % (para ordenar entre lojas). */
export interface OfferRow extends ProductRow {
  discount: number;
}

export interface ProductCard {
  id: string;
  name: string;
  image: Record<string, string> | null;
  priceCents: number;
  originalPriceCents: number | null;
  discountPercent: number | null;
  categoryId: string | null;
  store: { id: string; name: string; open: boolean; opensAt: string | null; distanceM: number; etaMinMinutes: number; etaMaxMinutes: number; rating: { average: number | null; count: number; isNew: boolean } };
}

export type ProductCriteria = Pick<ProductQuery, 'categoryIds' | 'minPriceCents' | 'maxPriceCents' | 'promoOnly' | 'minDiscountPct' | 'productIds'>;

/** Texto do usuário vira padrão LIKE seguro (`%`, `_` e `\` literais) e sem acento/caixa (mesma `f_norm` dos índices). */
export const likeEscape = (text: string): string => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Preço vigente do produto em SQL (promoção dentro da janela, RN-05). Usa o instante do banco. */
const EFFECTIVE_PRICE = sql`case when p.promo_price_cents is not null and p.promo_price_cents < p.base_price_cents and now() >= p.promo_starts_at and now() <= p.promo_ends_at then p.promo_price_cents else p.base_price_cents end`;
const PROMO_ACTIVE = sql`(p.promo_price_cents is not null and p.promo_price_cents < p.base_price_cents and now() >= p.promo_starts_at and now() <= p.promo_ends_at)`;

/**
 * Produtos que o cliente vê (RN-03): ativo, não pausado/removido pela moderação, de loja visível no ponto e com 1+
 * variação com disponível > 0 (sem estoque só aparece na página da loja). Ofertas e busca usam a mesma consulta.
 */
@Injectable()
export class ProductFeedService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly media: MediaService,
  ) {}

  /** Condições de produto visível (RN-03) + critérios de preço, desconto e categoria. Uma só lista para a busca de produtos e a de lojas. */
  private conditions(query: ProductCriteria): SQL[] {
    const conditions: SQL[] = [
      sql`p.status = 'active'`,
      sql`p.moderation_status in ('ok', 'review')`,
      sql`p.base_price_cents is not null`,
      sql`exists (select 1 from product_variants v where v.product_id = p.id and v.active and v.stock - v.reserved > 0)`,
    ];
    if (query.categoryIds?.length) conditions.push(sql`p.category_id = any(${pgArray(query.categoryIds, 'uuid')})`);
    if (query.minPriceCents !== undefined) conditions.push(sql`${EFFECTIVE_PRICE} >= ${query.minPriceCents}`);
    if (query.maxPriceCents !== undefined) conditions.push(sql`${EFFECTIVE_PRICE} <= ${query.maxPriceCents}`);
    if (query.promoOnly) conditions.push(PROMO_ACTIVE);
    // Mesma conta do selo de desconto; em inteiros para não recusar 10% exatos por arredondamento.
    if (query.minDiscountPct !== undefined) conditions.push(sql`${PROMO_ACTIVE} and (p.base_price_cents - p.promo_price_cents) * 100 >= ${query.minDiscountPct}::int * p.base_price_cents`);
    if (query.productIds) conditions.push(sql`p.id = any(${pgArray(query.productIds, 'uuid')})`);
    return conditions;
  }

  /** DEC-160: das lojas dadas, as que têm ao menos um produto no critério, com o maior desconto vigente entre esses produtos (0 sem promoção). */
  async matchingStores(storeIds: string[], criteria: ProductCriteria): Promise<Map<string, number>> {
    if (storeIds.length === 0) return new Map();
    const result = await this.db.execute<{ store_id: string; discount: number }>(sql`
      select p.store_id, floor(max(case when ${PROMO_ACTIVE} then (p.base_price_cents - p.promo_price_cents) * 100.0 / p.base_price_cents else 0 end))::int as discount
        from products p
       where p.store_id = any(${pgArray(storeIds, 'uuid')}) and ${sql.join(this.conditions(criteria), sql` and `)}
       group by p.store_id`);
    return new Map(result.rows.map((row) => [row.store_id, row.discount]));
  }

  async query(stores: FeedStore[], query: ProductQuery): Promise<ProductCard[]> {
    if (stores.length === 0) return [];
    const byId = new Map(stores.map((s) => [s.id, s]));
    const conditions = this.conditions(query);
    const text = query.q?.trim();
    const norm = text ? sql`f_norm(${text})` : null;
    let textCondition: SQL | null = null;
    if (norm && text) {
      // `a <% b` == `word_similarity(a, b) >= pg_trgm.word_similarity_threshold` (0,5, fixado na conexão: platform/database) e, ao contrário de `word_similarity(...) >= 0.5`, usa o índice GIN de trigramas.
      const fuzzy = text.length >= 4 ? sql` or ${norm} <% f_norm(p.name)` : sql``;
      textCondition = sql`(f_norm(p.name) like '%' || f_norm(${likeEscape(text)}) || '%'${fuzzy})`;
      conditions.push(textCondition);
    }

    const score = norm && text ? sql`(case when f_norm(p.name) like f_norm(${likeEscape(text)}) || '%' then 3 when f_norm(p.name) like '%' || f_norm(${likeEscape(text)}) || '%' then 2 else 0 end + word_similarity(${norm}, f_norm(p.name)))` : sql`0::float8`;
    const discount = sql`(case when ${PROMO_ACTIVE} then (p.base_price_cents - p.promo_price_cents) * 100.0 / p.base_price_cents else 0 end)`;
    const orderBy = {
      relevance: sql`d.is_open desc, ${score} desc, d.distance_m asc, p.id asc`,
      price_asc: sql`${EFFECTIVE_PRICE} asc, d.distance_m asc, p.id asc`,
      distance: sql`d.distance_m asc, ${score} desc, p.id asc`,
      rating: sql`d.rating desc, d.distance_m asc, p.id asc`,
      discount: sql`${discount} desc, d.distance_m asc, p.id asc`,
    }[query.sort];

    const feed = sql`unnest(${pgArray(stores.map((s) => s.id), 'uuid')}, ${pgArray(stores.map((s) => s.distanceM), 'int')}, ${pgArray(stores.map((s) => s.ratingAverage ?? 0), 'float8')}, ${pgArray(stores.map((s) => s.open), 'boolean')})`;
    // Busca por texto: o índice GIN de trigramas acha os produtos do termo UMA vez (CTE materializada) e só depois junta com as lojas do ponto. Sem isso o planejador
    // repetia a busca no índice uma vez por loja (200 voltas) ou lia a tabela inteira: 79 ms -> 11 ms medidos (20 mil produtos). O resultado é o mesmo (mesmas condições).
    const source = textCondition
      ? sql`with hit as materialized (select p.* from products p where p.status = 'active' and p.moderation_status in ('ok', 'review') and p.base_price_cents is not null and ${textCondition})
        select p.id, p.name, p.store_id, p.category_id, p.base_price_cents, p.promo_price_cents, p.promo_starts_at, p.promo_ends_at from hit p`
      : sql`select p.id, p.name, p.store_id, p.category_id, p.base_price_cents, p.promo_price_cents, p.promo_starts_at, p.promo_ends_at from products p`;
    const result = await this.db.execute<ProductRow>(sql`
      ${source}
        join ${feed} as d(store_id, distance_m, rating, is_open) on d.store_id = p.store_id
       where ${sql.join(conditions, sql` and `)}
       order by ${orderBy}
       limit ${query.limit} offset ${query.offset}
    `);
    return this.cards(result.rows, byId);
  }

  /** Linhas de produto + lojas visíveis -> cartões da vitrine (preço vigente, capa e loja). Usado pela busca, pelas ofertas e pelos mais vendidos. */
  async cards(rows: ProductRow[], byId: ReadonlyMap<string, FeedStore>): Promise<ProductCard[]> {
    const images = await this.covers(rows.map((row) => row.id));
    const now = new Date();
    return rows.map((row) => {
      const store = byId.get(row.store_id)!;
      const price = effectivePrice(row.base_price_cents, null, { promoPriceCents: row.promo_price_cents, promoStartsAt: row.promo_starts_at ? new Date(row.promo_starts_at) : null, promoEndsAt: row.promo_ends_at ? new Date(row.promo_ends_at) : null }, now);
      return {
        id: row.id,
        name: row.name,
        image: images.get(row.id) ?? null,
        priceCents: price.priceCents,
        originalPriceCents: price.originalCents,
        discountPercent: price.discountPct,
        categoryId: row.category_id,
        store: { id: store.id, name: store.name, open: store.open, opensAt: store.opensAt, distanceM: store.distanceM, etaMinMinutes: store.etaMinMinutes, etaMaxMinutes: store.etaMaxMinutes, rating: { average: store.ratingAverage, count: store.ratingCount, isNew: store.isNew } },
      };
    });
  }

  /**
   * Ofertas (promoção vigente, com estoque) de TODAS as lojas visíveis, no máximo `perStore` por loja, na ordem `desconto desc, id`. Não depende da posição
   * do cliente: a home junta as listas das lojas do ponto e desempata por distância (o mesmo resultado de uma consulta única por posição, que lia
   * 3 mil produtos e ordenava a cada home). Cacheada por poucos segundos em DiscoveryService.
   */
  async offersByStore(perStore: number): Promise<Map<string, OfferRow[]>> {
    const result = await this.db.execute<OfferRow>(sql`
      select * from (
        select p.id, p.name, p.store_id, p.category_id, p.base_price_cents, p.promo_price_cents, p.promo_starts_at, p.promo_ends_at,
               ((p.base_price_cents - p.promo_price_cents) * 100.0 / p.base_price_cents)::float8 as discount,
               row_number() over (partition by p.store_id order by (p.base_price_cents - p.promo_price_cents) * 100.0 / p.base_price_cents desc, p.id asc) as rn
          from products p
         where p.status = 'active' and p.moderation_status in ('ok', 'review') and p.base_price_cents is not null
           and ${PROMO_ACTIVE}
           and exists (select 1 from product_variants v where v.product_id = p.id and v.active and v.stock - v.reserved > 0)
      ) t where t.rn <= ${perStore}`);
    const byStore = new Map<string, OfferRow[]>();
    for (const row of result.rows) {
      const list = byStore.get(row.store_id) ?? [];
      list.push(row);
      byStore.set(row.store_id, list);
    }
    return byStore;
  }

  private async covers(productIds: string[]): Promise<Map<string, Record<string, string> | null>> {
    const map = new Map<string, Record<string, string> | null>();
    if (productIds.length === 0) return map;
    const rows = await this.db
      .select({ productId: productImages.productId, asset: mediaAssets })
      .from(productImages)
      .innerJoin(mediaAssets, eq(mediaAssets.id, productImages.assetId))
      .where(and(inArray(productImages.productId, productIds), eq(productImages.position, 0)))
      .orderBy(asc(productImages.position));
    for (const row of rows) map.set(row.productId, this.media.publicVariants(row.asset));
    return map;
  }
}
