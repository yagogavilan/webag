import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { inArray, sql } from 'drizzle-orm';
import { CacheService } from '../../platform/cache/cache.service.js';
import { LocalTtlCache } from '../../platform/cache/local-cache.js';
import { StorefrontCacheService } from '../../platform/cache/storefront-cache.service.js';
import type { Env } from '../../platform/config/env.js';
import { DRIZZLE, type Db } from '../../platform/database/database.module.js';
import { ParametersService } from '../admin/index.js';
import { MediaService } from '../media/index.js';
import { mediaAssets } from '../media/db/schema.js';
import { storeExtraCategories, storeHolidays, storeHours } from '../stores/db/schema.js';
import { computeEta, DeliveryFeesService, LogisticsAvailabilityService, pickTier } from '../logistics/index.js';
import { type WeeklyHours } from '../stores/index.js';
import { hoursToday, isOpen, nextOpening, type OpeningInput } from '../stores/index.js';
import { type GeoPoint, pointKey, pointSql } from './geo.js';
import { FeatureFlagsService } from '../admin/index.js';
import { paymentReady } from '../stores/index.js';

export type DiscoveryMode = 'delivery' | 'pickup';

/** Loja visível ao cliente naquele ponto (RN-03), já com distância, taxa e estado de abertura. Serializável (cache). */
export interface FeedStore {
  id: string;
  name: string;
  description: string | null;
  mainCategoryId: string | null;
  categoryIds: string[];
  logo: Record<string, string> | null;
  approvedAt: string;
  distanceM: number;
  deliversHere: boolean;
  /** BUG-016: a logística da Webag está aberta agora para a cidade da loja (horário e pausa); fechada = só retirada. */
  logisticsOpen: boolean;
  logisticsOpensAt: string | null;
  feeCents: number | null;
  freeAboveCents: number;
  minOrderCents: number;
  etaMinMinutes: number;
  etaMaxMinutes: number;
  pickupEnabled: boolean;
  acceptsExchange: boolean;
  open: boolean;
  opensAt: string | null;
  hoursToday: { start: string; end: string }[];
  ratingAverage: number | null;
  ratingCount: number;
  isNew: boolean;
}

interface StoreRow extends Record<string, unknown> {
  id: string;
  name: string;
  description: string | null;
  main_category_id: string | null;
  logo_asset_id: string | null;
  approved_at: Date;
  accepts_delivery: boolean;
  address_city_id: string | null;
  prep_minutes: number | null;
  pickup_enabled: boolean;
  voluntary_exchange_days: number;
  paused_until: Date | null;
  paused_indefinitely: boolean;
  avg_rating: number | null;
  rating_count: number;
}

/** Loja do catálogo da descoberta: tudo que NÃO depende da posição do cliente (a distância vem de uma consulta pequena por posição). */
interface DirectoryStore {
  row: StoreRow;
  weekly: WeeklyHours;
  holidays: string[];
  extraCategoryIds: string[];
  logo: Record<string, string> | null;
}

const FEED_TTL_SECONDS = 30;
const NEW_STORE_DAYS = 30;

/**
 * Lojas que o cliente enxerga num ponto (RN-03, RN-04). UMA consulta PostGIS (`ST_DWithin` sobre o GiST de
 * `stores.location`) devolve os candidatos dentro do raio máximo; a regra final de entrega (raio da loja, faixas
 * `[de, até)`) usa `deliveryFee`, a MESMA função do checkout e da prévia do lojista. Loja fora do raio some.
 */
@Injectable()
export class StoreFeedService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly cache: CacheService,
    private readonly params: ParametersService,
    private readonly media: MediaService,
    private readonly fees: DeliveryFeesService,
    private readonly availability: LogisticsAvailabilityService,
    private readonly config: ConfigService<Env, true>,
    private readonly flags: FeatureFlagsService,
    storefront: StorefrontCacheService,
  ) {
    // DEC-113: loja suspensa/reprovada/pausada, conta de recebimento, cidade desativada ou produto retirado mudam quem entra no catálogo; ele é pequeno (1 consulta por modo).
    storefront.register((event) => {
      if (event.scope !== 'product') this.directories.invalidate();
    });
  }

  /** Catálogo de lojas visíveis (sem a posição do cliente), em memória do processo; ver `directory`. */
  private readonly directories = new LocalTtlCache<Map<string, DirectoryStore>>(8);

  /** Aberta agora e nota, SEM posição (favoritas). Loja que não está no catálogo (sem produto, cidade desativada) fica de fora. */
  async statusOf(storeIds: string[]): Promise<Map<string, { open: boolean; opensAt: string | null; rating: { average: number | null; count: number; isNew: boolean }; pickupEnabled: boolean }>> {
    const inApp = await this.flags.paymentInApp();
    const [delivery, pickup, minRatings] = await Promise.all([this.directory('delivery', inApp), this.directory('pickup', inApp), this.params.getNumber('avaliacao_min_exibicao')]);
    const now = new Date();
    const today = new Date(now.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
    const result: Awaited<ReturnType<StoreFeedService['statusOf']>> = new Map();
    for (const id of storeIds) {
      const entry = delivery.get(id) ?? pickup.get(id);
      if (!entry) continue;
      const opening = StoreFeedService.openingOf(entry, today);
      const open = isOpen(opening, now);
      result.set(id, { open, opensAt: open ? null : (nextOpening(opening, now)?.toISOString() ?? null), rating: StoreFeedService.ratingOf(entry.row, minRatings), pickupEnabled: entry.row.pickup_enabled });
    }
    return result;
  }

  private static openingOf({ row, weekly, holidays }: DirectoryStore, today: string): OpeningInput {
    return {
      hours: weekly,
      holidays: new Set(holidays.filter((day) => day >= today)),
      pausedUntil: row.paused_until === null ? null : new Date(row.paused_until),
      pausedIndefinitely: row.paused_indefinitely,
    };
  }

  /** Média pública só a partir de `avaliacao_min_exibicao` avaliações (RN-12); antes disso, "Novo". */
  private static ratingOf(row: StoreRow, minRatings: number): { average: number | null; count: number; isNew: boolean } {
    const count = Number(row.rating_count);
    return { average: count >= minRatings && row.avg_rating !== null ? Math.round(row.avg_rating * 10) / 10 : null, count, isNew: count < minRatings };
  }

  async at(point: GeoPoint, mode: DiscoveryMode): Promise<FeedStore[]> {
    const inApp = await this.flags.paymentInApp();
    return this.cache.wrap('feed', `${mode}:${inApp ? 'app' : 'direct'}:${pointKey(point)}`, FEED_TTL_SECONDS, () => this.compute(point, mode, inApp));
  }

  /**
   * Catálogo das lojas elegíveis para o modo (aprovada, conta de recebimento ativa, produto ativo, cidade ativa, aceita o modo), com avaliação,
   * horários, feriados, categorias e logo. É a parte cara da descoberta e NÃO depende da posição: fica em memória por `FEED_DIRECTORY_TTL_SECONDS`
   * (single-flight: uma única requisição recalcula na virada). Antes, cada posição diferente do cliente refazia tudo isto (a home de 1.000 usuários
   * simultâneos nunca acertava o cache por posição).
   */
  private directory(mode: DiscoveryMode, inApp: boolean): Promise<Map<string, DirectoryStore>> {
    return this.directories.get(`${mode}:${inApp ? 'app' : 'direct'}`, this.config.get('FEED_DIRECTORY_TTL_SECONDS', { infer: true }) * 1000, () => this.loadDirectory(mode, inApp));
  }

  private async loadDirectory(mode: DiscoveryMode, inApp: boolean): Promise<Map<string, DirectoryStore>> {
    const result = await this.db.execute<StoreRow>(sql`
      select s.id, s.name, s.description, s.main_category_id, s.logo_asset_id, s.approved_at,
             s.address_city_id, ss.accepts_delivery,
             ss.prep_minutes, ss.pickup_enabled, ss.voluntary_exchange_days,
             ss.paused_until, ss.paused_indefinitely,
             r.avg_rating, coalesce(r.rating_count, 0)::int as rating_count
        from stores s
        join store_settings ss on ss.store_id = s.id
        join cities c on c.id = s.address_city_id and c.active
        left join lateral (
          select avg(rating)::float8 as avg_rating, count(*) as rating_count
            from reviews where store_id = s.id and product_id is null and status = 'published'
        ) r on true
       where s.status = 'approved'
         and s.location is not null
         and ${paymentReady(sql`s.id`, inApp)}
         and exists (select 1 from products p where p.store_id = s.id and p.status = 'active' and p.moderation_status in ('ok', 'review'))
         and ${mode === 'pickup' ? sql`ss.pickup_enabled` : sql`ss.accepts_delivery`}
       order by s.id
    `);
    const rows = result.rows;
    const directory = new Map<string, DirectoryStore>();
    if (rows.length === 0) return directory;
    const ids = rows.map((row) => row.id);
    const logoIds = rows.map((row) => row.logo_asset_id).filter((id): id is string => id !== null);
    const [hourRows, holidayRows, extraRows, logoRows] = await Promise.all([
      this.db.select().from(storeHours).where(inArray(storeHours.storeId, ids)),
      this.db.select().from(storeHolidays).where(inArray(storeHolidays.storeId, ids)),
      this.db.select().from(storeExtraCategories).where(inArray(storeExtraCategories.storeId, ids)),
      logoIds.length > 0 ? this.db.select().from(mediaAssets).where(inArray(mediaAssets.id, logoIds)) : Promise.resolve([]),
    ]);
    const logos = new Map(logoRows.map((asset) => [asset.id, this.media.publicVariants(asset)]));
    const weeklyOf = new Map<string, WeeklyHours>();
    for (const h of hourRows) {
      const weekly = weeklyOf.get(h.storeId) ?? {};
      (weekly[h.weekday] ??= []).push({ startMin: h.startMin, endMin: h.endMin });
      weeklyOf.set(h.storeId, weekly);
    }
    const holidaysOf = new Map<string, string[]>();
    for (const h of holidayRows) holidaysOf.set(h.storeId, [...(holidaysOf.get(h.storeId) ?? []), h.day]);
    const extrasOf = new Map<string, string[]>();
    for (const e of extraRows) extrasOf.set(e.storeId, [...(extrasOf.get(e.storeId) ?? []), e.categoryId]);
    for (const row of rows) {
      directory.set(row.id, { row, weekly: weeklyOf.get(row.id) ?? {}, holidays: holidaysOf.get(row.id) ?? [], extraCategoryIds: extrasOf.get(row.id) ?? [], logo: row.logo_asset_id ? (logos.get(row.logo_asset_id) ?? null) : null });
    }
    return directory;
  }

  private async compute(point: GeoPoint, mode: DiscoveryMode, inApp: boolean): Promise<FeedStore[]> {
    const now = new Date();
    const maxKm = await this.params.getNumber(mode === 'pickup' ? 'retirada_distancia_max_km' : 'raio_max_km');
    const minRatings = await this.params.getNumber('avaliacao_min_exibicao');
    // Por posição só a distância: ST_DWithin sobre o GiST de `stores.location` (ADR-008) devolve as lojas do raio; o resto vem do catálogo em memória.
    const [directory, near] = await Promise.all([
      this.directory(mode, inApp),
      this.db.execute<{ id: string; distance_m: number }>(sql`
        select s.id, round(ST_Distance(s.location, ${pointSql(point)}))::int as distance_m
          from stores s
         where s.status = 'approved' and s.location is not null and ST_DWithin(s.location, ${pointSql(point)}, ${maxKm * 1000})
      `),
    ]);
    const candidates = near.rows.filter((row) => directory.has(row.id)).sort((a, b) => (a.id < b.id ? -1 : 1));
    if (candidates.length === 0) return [];

    const today = new Date(now.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
    const [freeAbove, minOrder, radiusKm, etaConfig, pauses] = await Promise.all([this.params.getNumber('frete_gratis_acima_cents'), this.params.getNumber('pedido_minimo_cents'), this.params.getNumber('raio_max_km'), this.fees.etaConfig(), this.availability.listPauses()]);
    const tableCache = new Map<string | null, Promise<Awaited<ReturnType<DeliveryFeesService['resolve']>>>>();
    const feeTables = { get: (cityId: string | null) => tableCache.get(cityId) ?? tableCache.set(cityId, this.fees.resolve({ cityId, neighborhoodId: null })).get(cityId)! };
    const feed: FeedStore[] = [];
    const logisticsByCity = new Map<string, Awaited<ReturnType<LogisticsAvailabilityService['status']>>>();
    for (const hit of candidates) {
      const entry = directory.get(hit.id)!;
      const { row, extraCategoryIds, logo } = entry;
      const distanceM = Number(hit.distance_m);
      // L.1 (DEC-036): taxa da tabela do admin (cidade da loja como estimativa; o carrinho usa o destino exato) e raio global.
      const table = row.address_city_id ? ((await feeTables.get(row.address_city_id)) ?? (await feeTables.get(null))) : await feeTables.get(null);
      // DEC-053: o ETA (preparo da loja + despacho + deslocamento) acima do teto tira a loja da descoberta ("fora da área").
      const eta = computeEta(etaConfig, { distanceM, prepMin: row.prep_minutes });
      // RN-19 item 2 (BUG-021): a mesma conta do checkout (o fim da faixa precisa cair antes do fechamento), em cache por cidade + fim da faixa.
      const logisticsKey = `${row.address_city_id ?? ''}:${eta.toMin}`;
      if (!logisticsByCity.has(logisticsKey)) logisticsByCity.set(logisticsKey, await this.availability.statusWith(pauses, row.address_city_id, now, eta.toMin));
      const logistics = logisticsByCity.get(logisticsKey)!;
      const picked = row.accepts_delivery && distanceM <= radiusKm * 1000 && eta.withinCeiling && table ? pickTier(table.tiers, distanceM) : null;
      const fee = picked ? picked.tier.feeCents : null;
      const deliversHere = fee !== null;
      if (mode === 'delivery' && !deliversHere) continue; // fora do raio da loja: some da lista (RN-04)

      const opening = StoreFeedService.openingOf(entry, today);
      const open = isOpen(opening, now);
      const rating = StoreFeedService.ratingOf(row, minRatings);
      feed.push({
        id: row.id,
        name: row.name,
        description: row.description,
        mainCategoryId: row.main_category_id,
        categoryIds: [...new Set([...(row.main_category_id ? [row.main_category_id] : []), ...extraCategoryIds])],
        logo,
        approvedAt: new Date(row.approved_at).toISOString(),
        distanceM,
        deliversHere,
        logisticsOpen: logistics.open,
        logisticsOpensAt: logistics.opensAt?.toISOString() ?? null,
        feeCents: fee,
        freeAboveCents: freeAbove,
        minOrderCents: minOrder,
        etaMinMinutes: eta.fromMin,
        etaMaxMinutes: eta.toMin,
        pickupEnabled: row.pickup_enabled,
        acceptsExchange: row.voluntary_exchange_days > 0,
        open,
        opensAt: open ? null : (nextOpening(opening, now)?.toISOString() ?? null),
        hoursToday: hoursToday(opening, now),
        ratingAverage: rating.average,
        ratingCount: rating.count,
        isNew: rating.isNew,
      });
    }
    return feed;
  }

  /** Ordem da home e da relevância (RN-03, HIP-032): abertas primeiro, depois ETA (DEC-053), depois distância e avaliação. */
  static byRelevance(a: FeedStore, b: FeedStore): number {
    if (a.open !== b.open) return a.open ? -1 : 1;
    if (a.etaMinMinutes + a.etaMaxMinutes !== b.etaMinMinutes + b.etaMaxMinutes) return a.etaMinMinutes + a.etaMaxMinutes - (b.etaMinMinutes + b.etaMaxMinutes); // DEC-053: a mais rápida primeiro
    if (a.distanceM !== b.distanceM) return a.distanceM - b.distanceM;
    return (b.ratingAverage ?? 0) - (a.ratingAverage ?? 0) || a.name.localeCompare(b.name);
  }

  static isRecent(store: FeedStore, now: Date): boolean {
    return now.getTime() - new Date(store.approvedAt).getTime() <= NEW_STORE_DAYS * 86_400_000;
  }
}
