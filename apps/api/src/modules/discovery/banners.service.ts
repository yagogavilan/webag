import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gt, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import type { RequestContext } from '../../platform/auth/decorators.js';
import { CacheService } from '../../platform/cache/cache.service.js';
import { DRIZZLE, type Db, type Tx } from '../../platform/database/database.module.js';
import { errors } from '../../platform/http/app-error.js';
import { AuditService, FeatureFlagsService, ParametersService } from '../admin/index.js';
import { categories, cities } from '../admin/db/schema.js';
import { products } from '../catalog/db/schema.js';
import { MediaService, type MediaAsset } from '../media/index.js';
import { mediaAssets } from '../media/db/schema.js';
import { stores } from '../stores/db/schema.js';
import { paymentReady } from '../stores/payment-ready.sql.js';
import { banners, BANNER_CAMPAIGNS, type BannerDestination } from './db/schema.js';
import { PromoPagesService } from './promo-pages.service.js';

export type Banner = typeof banners.$inferSelect;

export interface BannerInput {
  title: string;
  imageAssetId: string;
  cityId?: string | null;
  destinationType: BannerDestination;
  destinationId?: string | null;
  destinationCode?: string | null;
  startsAt: Date;
  /** Ausente ou nulo = sem data para terminar (gravado como `NO_END`). */
  endsAt?: Date | null;
  position?: number;
  active?: boolean;
}

const PUBLIC_TTL_SECONDS = 60;
/** DEC-160: banner sem data de fim. Um fim muito distante mantém todas as consultas de vigência (e o limite RN-T12) iguais. */
const NO_END = new Date('9999-12-31T23:59:59.000Z');
const MAX_ACTIVE_PER_SCOPE = 10;

/** Banners da home (WB-011 leitura pública com cache curto; WB-115 gestão pelo admin com auditoria). */
@Injectable()
export class BannersService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly cache: CacheService,
    private readonly media: MediaService,
    private readonly audit: AuditService,
    private readonly params: ParametersService,
    private readonly promos: PromoPagesService,
    private readonly flags: FeatureFlagsService,
  ) {}

  present(banner: Banner, asset: MediaAsset | null) {
    return {
      id: banner.id,
      title: banner.title,
      image: { urls: this.media.publicVariants(asset) ?? {} },
      destination: { type: banner.destinationType, id: banner.destinationId, code: banner.destinationCode },
      position: banner.position,
    };
  }

  /** Vigentes agora, da cidade pedida ou de todas. Sem dado pessoal: cache compartilhado de 60 s. */
  async listPublic(cityId: string | undefined) {
    // O modo de pagamento faz parte da chave: virar o pagamento não pode deixar no carrossel, por 60 s, loja que não vende no modo novo.
    const inApp = await this.flags.paymentInApp();
    return this.cache.wrap('banners', `${inApp ? 'app' : 'direct'}:${cityId ?? 'all'}`, PUBLIC_TTL_SECONDS, async () => {
      const now = new Date();
      const rows = await this.db
        .select({ banner: banners, asset: mediaAssets })
        .from(banners)
        .innerJoin(mediaAssets, eq(mediaAssets.id, banners.imageAssetId))
        .where(and(eq(banners.active, true), lte(banners.startsAt, now), gt(banners.endsAt, now), cityId ? or(isNull(banners.cityId), eq(banners.cityId, cityId)) : isNull(banners.cityId)))
        .orderBy(asc(banners.position), asc(banners.createdAt))
        .limit(MAX_ACTIVE_PER_SCOPE);
      const dead = await this.deadDestinations(rows.map((r) => r.banner), cityId, inApp);
      return rows.filter((row) => !dead.has(row.banner.id)).map((row) => this.present(row.banner, row.asset));
    });
  }

  /** WB-410 C4 / WB-412 C4: banner cujo destino acabou (loja indisponível, produto fora, promoção encerrada ou vazia) sai do carrossel. */
  private async deadDestinations(rows: Banner[], cityId: string | undefined, inApp: boolean): Promise<Set<string>> {
    const ids = (type: BannerDestination) => rows.filter((b) => b.destinationType === type && b.destinationId).map((b) => b.destinationId!);
    const [storeIds, productIds, promoIds] = [ids('store'), ids('product'), ids('promo')];
    const [okStores, okProducts, okPromos] = await Promise.all([
      storeIds.length ? this.db.select({ id: stores.id }).from(stores).where(and(inArray(stores.id, storeIds), eq(stores.status, 'approved'), paymentReady(sql`${stores.id}`, inApp))) : [],
      productIds.length
        ? this.db.select({ id: products.id }).from(products).innerJoin(stores, eq(stores.id, products.storeId)).where(and(inArray(products.id, productIds), eq(products.status, 'active'), inArray(products.moderationStatus, ['ok', 'review']), eq(stores.status, 'approved'), paymentReady(sql`${stores.id}`, inApp)))
        : [],
      this.promos.liveWithItems(promoIds, cityId),
    ]);
    const live: Partial<Record<BannerDestination, Set<string>>> = { store: new Set(okStores.map((r) => r.id)), product: new Set(okProducts.map((r) => r.id)), promo: okPromos };
    return new Set(rows.filter((b) => b.destinationId && live[b.destinationType] && !live[b.destinationType]!.has(b.destinationId)).map((b) => b.id));
  }

  /** WB-115 C5: o app avisa a impressão e o clique; só conta banner vigente (sem dado do aparelho nem do cliente). */
  async recordEvent(id: string, type: 'impression' | 'click'): Promise<void> {
    const now = new Date();
    const live = and(eq(banners.id, id), eq(banners.active, true), lte(banners.startsAt, now), gt(banners.endsAt, now));
    await this.db
      .update(banners)
      .set(type === 'impression' ? { impressions: sql`${banners.impressions} + 1` } : { clicks: sql`${banners.clicks} + 1` })
      .where(live);
  }

  async listAdmin() {
    const rows = await this.db
      .select({ banner: banners, asset: mediaAssets })
      .from(banners)
      .innerJoin(mediaAssets, eq(mediaAssets.id, banners.imageAssetId))
      .orderBy(asc(banners.position), asc(banners.createdAt));
    const now = Date.now();
    return rows.map(({ banner, asset }) => ({
      ...this.present(banner, asset),
      cityId: banner.cityId,
      startsAt: banner.startsAt.toISOString(),
      endsAt: banner.endsAt.toISOString(),
      openEnded: banner.endsAt.getTime() >= NO_END.getTime(),
      imageAssetId: banner.imageAssetId,
      active: banner.active,
      impressions: banner.impressions,
      clicks: banner.clicks,
      /** Taxa de cliques em % com 1 casa (nula sem impressão). */
      ctrPct: banner.impressions > 0 ? Math.round((banner.clicks * 1000) / banner.impressions) / 10 : null,
      live: banner.active && banner.startsAt.getTime() <= now && banner.endsAt.getTime() > now,
    }));
  }

  private async validate(input: BannerInput): Promise<MediaAsset> {
    const asset = await this.media.requireReadyBanner(input.imageAssetId);
    if ((input.endsAt ?? NO_END) <= input.startsAt) throw errors.validation([{ field: 'endsAt', message: 'O fim precisa ser depois do início.' }]);
    if (input.cityId) {
      const [city] = await this.db.select({ id: cities.id }).from(cities).where(eq(cities.id, input.cityId));
      if (!city) throw errors.validation([{ field: 'cityId', message: 'Cidade não encontrada.' }]);
    }
    const bad = (field: string, message: string) => errors.validation([{ field, message }]);
    switch (input.destinationType) {
      case 'none':
        break;
      case 'coupon':
        if (!input.destinationCode) throw bad('destinationCode', 'Informe o código do cupom.');
        break;
      case 'campaign':
        if (!(BANNER_CAMPAIGNS as readonly string[]).includes(input.destinationCode ?? '')) throw bad('destinationCode', 'Escolha a lista: maiores descontos, entrega grátis ou melhor avaliadas.');
        break;
      case 'promo':
        if (!input.destinationId) throw bad('destinationId', 'Informe o destino do banner.');
        await this.promos.assertLinkable(input.destinationId);
        break;
      default: {
        if (!input.destinationId) throw bad('destinationId', 'Informe o destino do banner.');
        const table = { store: stores, category: categories, product: products }[input.destinationType];
        const [found] = await this.db.select({ id: table.id }).from(table).where(eq(table.id, input.destinationId));
        if (!found) throw bad('destinationId', 'Destino não encontrado.');
      }
    }
    return asset;
  }

  /**
   * RN-T12 / WB-411 C4: no máximo `banners_ativos_max` banners no ar ao mesmo tempo para uma cidade (os de todas as cidades contam em cada uma).
   * Conta os ativos cujo período cruza o do banner; sob trava, duas publicações simultâneas não furam o limite.
   */
  private async assertRoom(tx: Tx, input: BannerInput, selfId: string | null): Promise<void> {
    if (input.active === false) return;
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('banners:active'))`);
    const max = await this.params.getNumber('banners_ativos_max');
    const res = await tx.execute<{ n: number }>(sql`
      select coalesce(max(n), 0)::int as n from (
        select c.city_id, count(b.id) as n
          from (select ${input.cityId ?? null}::uuid as city_id
                union select city_id from banners where ${input.cityId ?? null}::uuid is null) c
          left join banners b on b.active and (b.city_id is null or b.city_id = c.city_id)
               and b.starts_at < ${(input.endsAt ?? NO_END).toISOString()}::timestamptz and b.ends_at > greatest(${input.startsAt.toISOString()}::timestamptz, now())
               and (${selfId}::uuid is null or b.id <> ${selfId}::uuid)
         group by c.city_id) t`);
    if ((res.rows[0]?.n ?? 0) >= max) throw errors.unprocessable('BANNER_LIMIT_REACHED', 'Limite de banners no ar', { detail: `Já há ${max} banners no ar neste período. Desative um antes de publicar outro.` });
  }

  private values(input: BannerInput) {
    return {
      title: input.title,
      imageAssetId: input.imageAssetId,
      cityId: input.cityId ?? null,
      destinationType: input.destinationType,
      destinationId: ['none', 'coupon', 'campaign'].includes(input.destinationType) ? null : (input.destinationId ?? null),
      destinationCode: ['coupon', 'campaign'].includes(input.destinationType) ? (input.destinationCode ?? null) : null,
      startsAt: input.startsAt,
      endsAt: input.endsAt ?? NO_END,
      position: input.position ?? 0,
      active: input.active ?? true,
    };
  }

  async create(input: BannerInput, ctx: RequestContext) {
    const asset = await this.validate(input);
    const banner = await this.db.transaction(async (tx) => {
      await this.assertRoom(tx, input, null);
      const [row] = await tx.insert(banners).values({ ...this.values(input), createdBy: ctx.principal?.userId ?? null }).returning();
      if (!row) throw new Error('Banner não criado');
      await this.audit.record(tx, ctx, { action: 'banner.create', targetType: 'banner', targetId: row.id, after: { ...row } });
      return row;
    });
    await this.cache.bump('banners');
    return this.present(banner, asset);
  }

  async update(id: string, patch: Partial<BannerInput>, ctx: RequestContext) {
    const result = await this.db.transaction(async (tx) => {
      const [before] = await tx.select().from(banners).where(eq(banners.id, id)).for('update');
      if (!before) throw errors.notFound('Banner não encontrado.');
      const merged: BannerInput = {
        title: patch.title ?? before.title,
        imageAssetId: patch.imageAssetId ?? before.imageAssetId,
        cityId: patch.cityId === undefined ? before.cityId : patch.cityId,
        destinationType: patch.destinationType ?? before.destinationType,
        destinationId: patch.destinationId === undefined ? before.destinationId : patch.destinationId,
        destinationCode: patch.destinationCode === undefined ? before.destinationCode : patch.destinationCode,
        startsAt: patch.startsAt ?? before.startsAt,
        endsAt: patch.endsAt === undefined ? before.endsAt : (patch.endsAt ?? NO_END),
        position: patch.position ?? before.position,
        active: patch.active ?? before.active,
      };
      const asset = await this.validate(merged);
      await this.assertRoom(tx, merged, id);
      const [after] = await tx.update(banners).set({ ...this.values(merged), updatedAt: new Date() }).where(eq(banners.id, id)).returning();
      if (!after) throw new Error('Banner não atualizado');
      await this.audit.record(tx, ctx, { action: 'banner.update', targetType: 'banner', targetId: id, before: { ...before }, after: { ...after } });
      return this.present(after, asset);
    });
    await this.cache.bump('banners');
    return result;
  }

  /** WB-411 C3: cópia com a MESMA imagem e o mesmo destino, desativada (não entra no ar nem no limite até o admin ativar). */
  async duplicate(id: string, ctx: RequestContext) {
    const result = await this.db.transaction(async (tx) => {
      const [source] = await tx.select().from(banners).where(eq(banners.id, id));
      if (!source) throw errors.notFound('Banner não encontrado.');
      // Só o conteúdo: id, datas de registro, contadores e autor são os da cópia.
      const { imageAssetId, cityId, destinationType, destinationId, destinationCode, startsAt, endsAt, position } = source;
      const suffix = ' (cópia)';
      const [row] = await tx
        .insert(banners)
        .values({ imageAssetId, cityId, destinationType, destinationId, destinationCode, startsAt, endsAt, position, title: `${source.title.slice(0, 80 - suffix.length)}${suffix}`, active: false, createdBy: ctx.principal?.userId ?? null })
        .returning();
      if (!row) throw new Error('Banner não duplicado');
      await this.audit.record(tx, ctx, { action: 'banner.create', targetType: 'banner', targetId: row.id, after: { ...row, duplicatedFrom: id } });
      const [asset] = await tx.select().from(mediaAssets).where(eq(mediaAssets.id, row.imageAssetId));
      return this.present(row, asset ?? null);
    });
    await this.cache.bump('banners');
    return result;
  }

  async remove(id: string, ctx: RequestContext): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [gone] = await tx.delete(banners).where(eq(banners.id, id)).returning();
      if (!gone) throw errors.notFound('Banner não encontrado.');
      await this.audit.record(tx, ctx, { action: 'banner.delete', targetType: 'banner', targetId: id, before: { ...gone } });
    });
    await this.cache.bump('banners');
  }
}
