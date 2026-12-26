import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, inArray, isNotNull, isNull, lte } from 'drizzle-orm';
import type { RequestContext } from '../../platform/auth/decorators.js';
import { DRIZZLE, type Db } from '../../platform/database/database.module.js';
import { AppError, errors } from '../../platform/http/app-error.js';
import { decodeCursor, encodeCursor, parseLimit, timestampCursorBefore, timestampOrderDesc } from '../../platform/http/pagination.js';
import { RateLimitService } from '../../platform/ratelimit/rate-limit.service.js';
import { AuditService, ParametersService } from '../admin/index.js';
import { users } from '../identity/db/schema.js';
import { IdempotencyService } from '../idempotency/index.js';
import { MediaService, type MediaAsset } from '../media/index.js';
import { mediaAssets } from '../media/db/schema.js';
import { stores } from '../stores/db/schema.js';
import { storeNoticeLimits, storeNotices } from './db/schema.js';
import { nextSendAt, releasesAt, spDay } from './domain/calendar.js';
import { exhaustedWindows, pushState } from './domain/quota.js';
import { noticeTextProblem } from './domain/text.js';
import { NOTICE_TTL_MS, NoticeDispatchService } from './dispatch.service.js';
import { FollowsService } from './follows.service.js';
import { NoticeLimitsService } from './limits.service.js';

export interface PublishInput {
  text: string;
  imageAssetId?: string | undefined;
  /** `push` = avisar os seguidores; `page` = só publicar na página da loja (não conta). */
  channel: 'push' | 'page';
  acceptOfferTerms?: boolean | undefined;
}

type NoticeRow = typeof storeNotices.$inferSelect;

/** Anti-inundação de publicações por loja (a página não tem o limite de avisos). */
const PUBLISH_PER_DAY = 20;
const VISIBLE_STATUSES = ['sending', 'sent', 'page_only', 'failed'] as const;

/** WB-414 a 416: a loja publica e envia novidades; o cliente lê na página da loja; o admin remove. */
@Injectable()
export class NoticesService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly media: MediaService,
    private readonly audit: AuditService,
    private readonly params: ParametersService,
    private readonly limiter: RateLimitService,
    private readonly idempotency: IdempotencyService,
    private readonly limits: NoticeLimitsService,
    private readonly follows: FollowsService,
    private readonly dispatcher: NoticeDispatchService,
  ) {}

  private async storeStatus(storeId: string): Promise<string | undefined> {
    return (await this.db.select({ status: stores.status }).from(stores).where(eq(stores.id, storeId)))[0]?.status;
  }

  private image(asset: MediaAsset | null) {
    return asset ? { urls: this.media.publicVariants(asset) ?? {} } : null;
  }

  private present(row: NoticeRow, asset: MediaAsset | null, authorName?: string | null) {
    return {
      id: row.id,
      text: row.text,
      image: this.image(asset),
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      scheduledFor: row.status === 'scheduled' ? (row.scheduledFor?.toISOString() ?? null) : null,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      expiresAt: row.expiresAt?.toISOString() ?? null,
      recipients: row.recipientsCount,
      removedAt: row.removedAt?.toISOString() ?? null,
      removedBy: row.removedBy,
      removalReason: row.removalReason,
      ...(authorName === undefined ? {} : { authorName: authorName?.trim().split(/\s+/)[0] ?? null }),
    };
  }

  private async byId(noticeId: string) {
    const [row] = await this.db.select({ notice: storeNotices, asset: mediaAssets }).from(storeNotices).leftJoin(mediaAssets, eq(mediaAssets.id, storeNotices.imageAssetId)).where(eq(storeNotices.id, noticeId));
    return row;
  }

  // ------------------------------------------------------------------ lojista

  /** Contadores "restam X de A": os do dia em que um envio feito agora sairia (hoje, ou amanhã depois das 20h). */
  async quota(storeId: string, now = new Date()) {
    const row = await this.limits.view(storeId);
    const window = String(await this.params.get('aviso_loja_janela'));
    const sendAt = nextSendAt(now, window);
    const usage = await this.limits.usage(this.db, storeId, sendAt);
    const releases = releasesAt(sendAt);
    const [from = '', to = ''] = window.split('-');
    return {
      state: pushState(row.enabled, row, usage),
      followers: await this.follows.count(storeId),
      offerTermsAccepted: row.offerAcceptedAt !== null,
      sendWindow: { from, to, open: sendAt.getTime() === now.getTime(), nextSendAt: sendAt.toISOString() },
      referenceDay: spDay(sendAt),
      day: { used: usage.day, limit: row.perDay, releasesAt: releases.day.toISOString() },
      week: { used: usage.week, limit: row.perWeek, releasesAt: releases.week.toISOString() },
      month: { used: usage.month, limit: row.perMonth, releasesAt: releases.month.toISOString() },
    };
  }

  async publish(storeId: string, authorUserId: string, input: PublishInput, idempotencyKey: string) {
    const text = input.text.trim();
    const problem = noticeTextProblem(text);
    if (problem) throw errors.validation([{ field: 'text', message: problem }]);
    let created: string | null = null;
    const result = await this.idempotency.run(
      `store-notice:${storeId}`,
      idempotencyKey,
      input,
      async () => {
        created = await this.create(storeId, authorUserId, { ...input, text });
        return { noticeId: created };
      },
      { reusedStatus: 409, keepError: () => false },
    );
    // Só a criação dispara o envio (a repetição da chave devolve o que já existe); falhou agora, a varredura pega.
    if (created) await this.dispatcher.dispatch(created).catch(() => undefined);
    const row = await this.byId(result.noticeId);
    return this.present(row!.notice, row!.asset);
  }

  private async create(storeId: string, authorUserId: string, input: PublishInput): Promise<string> {
    if ((await this.storeStatus(storeId)) !== 'approved') throw errors.conflict('STORE_NOT_ACTIVE', 'A loja não está ativa', 'Só loja aprovada e ativa publica novidades.');
    if (input.imageAssetId) await this.media.requireReady(input.imageAssetId, { storeId, purposes: ['store_notice'] });
    await this.limiter.enforce(`rl:store-notice:${storeId}`, PUBLISH_PER_DAY, 86_400);
    const window = String(await this.params.get('aviso_loja_janela'));
    const followers = input.channel === 'push' ? await this.follows.count(storeId) : 0;
    return this.db.transaction(async (tx) => {
      await this.limits.ensure(tx, storeId);
      // A linha do limite é a trava por loja: 2 envios simultâneos para 1 vaga se enfileiram (WB-414 C4).
      const [limit] = await tx.select().from(storeNoticeLimits).where(eq(storeNoticeLimits.storeId, storeId)).for('update');
      if (!limit!.offerAcceptedAt) {
        if (!input.acceptOfferTerms) throw errors.unprocessable('OFFER_TERMS_REQUIRED', 'Aceite o compromisso de oferta', { detail: 'Marque que vai cumprir o que anunciar.' });
        await tx.update(storeNoticeLimits).set({ offerAcceptedAt: new Date(), offerAcceptedBy: authorUserId }).where(eq(storeNoticeLimits.storeId, storeId));
      }
      const now = new Date();
      let scheduledFor: Date | null = null;
      if (input.channel === 'push') {
        const sendAt = nextSendAt(now, window);
        const usage = await this.limits.usage(tx, storeId, sendAt);
        const state = pushState(limit!.enabled, limit!, usage);
        if (state === 'disabled' || state === 'zero_limit') throw errors.conflict('NOTICE_PUSH_DISABLED', 'Envio de avisos desativado', 'A notificação está desligada para a sua loja. Você ainda pode publicar na página da loja.');
        if (state === 'limit_reached') {
          const exhausted = exhaustedWindows(limit!, usage);
          const releases = releasesAt(sendAt);
          const last = exhausted.map((w) => releases[w]).sort((a, b) => b.getTime() - a.getTime())[0]!;
          throw new AppError(409, 'NOTICE_LIMIT_REACHED', 'Limite de avisos atingido', { detail: 'Não foi enviado: o limite de avisos acabou. Seu texto continua aqui.', extensions: { exhausted, releasesAt: last.toISOString() } });
        }
        if (followers > 0) scheduledFor = sendAt; // sem seguidor, só publica na página (não conta, RN-T18)
      }
      const [row] = await tx
        .insert(storeNotices)
        .values({
          storeId,
          authorUserId,
          text: input.text,
          imageAssetId: input.imageAssetId ?? null,
          status: scheduledFor ? 'scheduled' : 'page_only',
          scheduledFor,
          pushDay: scheduledFor ? spDay(scheduledFor) : null,
          publishedAt: scheduledFor ? null : now,
          expiresAt: scheduledFor ? null : new Date(now.getTime() + NOTICE_TTL_MS),
        })
        .returning({ id: storeNotices.id });
      return row!.id;
    });
  }

  /** Cancela um envio agendado (devolve o limite). Repetir é idempotente. */
  async cancel(storeId: string, noticeId: string) {
    const [done] = await this.db.update(storeNotices).set({ status: 'cancelled' }).where(and(eq(storeNotices.id, noticeId), eq(storeNotices.storeId, storeId), eq(storeNotices.status, 'scheduled'))).returning({ id: storeNotices.id });
    const row = await this.byId(noticeId);
    if (!row || row.notice.storeId !== storeId) throw errors.notFound('Aviso não encontrado.');
    if (!done && row.notice.status !== 'cancelled') throw errors.conflict('NOTICE_NOT_CANCELLABLE', 'Este aviso já foi enviado', 'Depois de enviado não dá para cancelar; você pode apagar da loja.');
    return this.present(row.notice, row.asset);
  }

  /** "Apagar da loja": some para o cliente; o histórico fica e, se já foi enviado, continua contando (RN-T18). Agendado é cancelado. */
  async removeByStore(storeId: string, noticeId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(storeNotices).where(and(eq(storeNotices.id, noticeId), eq(storeNotices.storeId, storeId))).for('update');
      if (!row) throw errors.notFound('Aviso não encontrado.');
      if (row.removedAt) return;
      await tx.update(storeNotices).set({ removedAt: new Date(), removedBy: 'store', ...(row.status === 'scheduled' ? { status: 'cancelled' as const } : {}) }).where(eq(storeNotices.id, noticeId));
    });
  }

  /** WB-414 C8: todos os avisos, inclusive apagados, com data, autor, texto e quantos receberam. */
  async history(storeId: string, query: { cursor?: string | undefined; limit?: string | undefined }) {
    const limit = parseLimit(query.limit);
    const cursor = decodeCursor<{ at: string; id: string }>(query.cursor);
    const rows = await this.db
      .select({ notice: storeNotices, asset: mediaAssets, author: users.name })
      .from(storeNotices)
      .innerJoin(users, eq(users.id, storeNotices.authorUserId))
      .leftJoin(mediaAssets, eq(mediaAssets.id, storeNotices.imageAssetId))
      .where(and(eq(storeNotices.storeId, storeId), timestampCursorBefore(storeNotices.createdAt, storeNotices.id, cursor)))
      .orderBy(...timestampOrderDesc(storeNotices.createdAt, storeNotices.id))
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return { data: page.map((r) => this.present(r.notice, r.asset, r.author)), nextCursor: rows.length > limit && last ? encodeCursor({ at: last.notice.createdAt.toISOString(), id: last.notice.id }) : null };
  }

  // ------------------------------------------------------------------ público

  private publicView(row: NoticeRow, asset: MediaAsset | null) {
    return { id: row.id, storeId: row.storeId, text: row.text, image: this.image(asset), publishedAt: row.publishedAt!.toISOString(), expiresAt: row.expiresAt!.toISOString() };
  }

  private visible(now: Date) {
    return and(isNull(storeNotices.removedAt), inArray(storeNotices.status, [...VISIBLE_STATUSES]), isNotNull(storeNotices.publishedAt), lte(storeNotices.publishedAt, now), gt(storeNotices.expiresAt, now));
  }

  /** Novidades no ar da loja (7 dias). Loja indisponível: lista vazia. */
  async forStore(storeId: string) {
    const now = new Date();
    const rows = await this.db
      .select({ notice: storeNotices, asset: mediaAssets })
      .from(storeNotices)
      .innerJoin(stores, eq(stores.id, storeNotices.storeId))
      .leftJoin(mediaAssets, eq(mediaAssets.id, storeNotices.imageAssetId))
      .where(and(eq(storeNotices.storeId, storeId), eq(stores.status, 'approved'), this.visible(now)))
      .orderBy(desc(storeNotices.publishedAt))
      .limit(20);
    return { data: rows.map((r) => this.publicView(r.notice, r.asset)), nextCursor: null };
  }

  /** O toque no push abre o aviso; apagado ou vencido: 410 "Aviso removido" (WB-415 C4). */
  async one(noticeId: string) {
    const [row] = await this.db
      .select({ notice: storeNotices, asset: mediaAssets })
      .from(storeNotices)
      .innerJoin(stores, eq(stores.id, storeNotices.storeId))
      .leftJoin(mediaAssets, eq(mediaAssets.id, storeNotices.imageAssetId))
      .where(and(eq(storeNotices.id, noticeId), eq(stores.status, 'approved'), this.visible(new Date())));
    if (row) return this.publicView(row.notice, row.asset);
    const [exists] = await this.db.select({ publishedAt: storeNotices.publishedAt }).from(storeNotices).where(eq(storeNotices.id, noticeId));
    if (!exists?.publishedAt) throw errors.notFound('Aviso não encontrado.');
    throw errors.gone('NOTICE_REMOVED', 'Aviso removido', 'Esta novidade não está mais disponível.');
  }

  // -------------------------------------------------------------------- admin

  /** WB-416 C2: o admin remove com motivo; a loja vê o motivo no histórico. `disableSends` desliga os envios dela. */
  async removeByAdmin(noticeId: string, input: { reason: string; disableSends: boolean }, ctx: RequestContext): Promise<{ storeId: string }> {
    return this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(storeNotices).where(eq(storeNotices.id, noticeId)).for('update');
      if (!row) throw errors.notFound('Aviso não encontrado.');
      if (!(row.removedAt && row.removedBy === 'admin')) {
        await tx.update(storeNotices).set({ removedAt: new Date(), removedBy: 'admin', removalReason: input.reason.slice(0, 200), ...(row.status === 'scheduled' ? { status: 'cancelled' as const } : {}) }).where(eq(storeNotices.id, noticeId));
        await this.audit.record(tx, ctx, { action: 'store_notice.remove', targetType: 'store_notice', targetId: noticeId, storeId: row.storeId, reason: input.reason, after: { removedBy: 'admin' } });
      }
      if (input.disableSends) {
        await this.limits.ensure(tx, row.storeId);
        const [off] = await tx.update(storeNoticeLimits).set({ enabled: false, updatedAt: new Date(), updatedBy: ctx.principal?.userId ?? null }).where(and(eq(storeNoticeLimits.storeId, row.storeId), eq(storeNoticeLimits.enabled, true))).returning({ storeId: storeNoticeLimits.storeId });
        if (off) await this.audit.record(tx, ctx, { action: 'store_notice_limits.update', targetType: 'store', targetId: row.storeId, storeId: row.storeId, before: { enabled: true }, after: { enabled: false }, reason: input.reason });
      }
      return { storeId: row.storeId };
    });
  }
}
