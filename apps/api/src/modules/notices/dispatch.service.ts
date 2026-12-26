import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { and, asc, count, eq, gte, inArray, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { DRIZZLE, type Db, type Tx } from '../../platform/database/database.module.js';
import { safeErrorMessage } from '../../platform/logging/mask.js';
import { ParametersService } from '../admin/index.js';
import { users } from '../identity/db/schema.js';
import { PushTransport, pushDevices } from '../notifications/index.js';
import { stores } from '../stores/db/schema.js';
import { storeFollows, storeNoticeRecipients, storeNotices } from './db/schema.js';
import { nextSendAt, spDay, spMidnight, windowsOf } from './domain/calendar.js';
import { FollowsService } from './follows.service.js';
import { NoticeLimitsService } from './limits.service.js';

export const NOTICE_TTL_MS = 7 * 86_400_000;
const LEASE_MS = 2 * 60_000;
/** Fan-out limitado: lotes pequenos e no máximo tantos por chamada; o resto fica para a próxima varredura. */
const BATCH = 100;
const MAX_BATCHES_PER_RUN = 5;
const SWEEP_MS = 30_000;

interface Claimed {
  userId: string;
  devices: { id: string; token: string }[];
}

/**
 * ADR-022: envio dos avisos sem fila externa. Idempotente por construção: o aviso é tomado por um processo de cada vez (lease), cada
 * destinatário tem UMA linha e ela é marcada `sent` ANTES de chamar o provedor (no máximo 1 push por aviso e pessoa; queda no meio perde o
 * push de um lote, nunca repete). Falha de push não derruba a publicação na página.
 */
@Injectable()
export class NoticeDispatchService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(NoticeDispatchService.name);
  private timer: NodeJS.Timeout | undefined;

  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly push: PushTransport,
    private readonly params: ParametersService,
    private readonly limits: NoticeLimitsService,
    private readonly follows: FollowsService,
  ) {}

  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV === 'test' || process.env.WEBAG_CLI === '1') return;
    this.timer = setInterval(() => void this.sweep().catch((e: unknown) => this.logger.error(safeErrorMessage(e))), SWEEP_MS).unref();
  }

  onApplicationShutdown(): void {
    clearInterval(this.timer);
  }

  /** Avisos agendados que venceram e envios interrompidos (lease vencido). */
  async sweep(now = new Date()): Promise<number> {
    const due = await this.db
      .select({ id: storeNotices.id })
      .from(storeNotices)
      .where(or(and(eq(storeNotices.status, 'scheduled'), lte(storeNotices.scheduledFor, now)), and(eq(storeNotices.status, 'sending'), or(isNull(storeNotices.leaseUntil), lt(storeNotices.leaseUntil, now)))))
      .orderBy(asc(storeNotices.scheduledFor))
      .limit(20);
    for (const { id } of due) await this.dispatch(id, now).catch((e: unknown) => this.logger.warn(`envio de aviso falhou: ${safeErrorMessage(e)}`));
    return due.length;
  }

  async dispatch(noticeId: string, now = new Date()): Promise<void> {
    if (!(await this.start(noticeId, now))) return;
    for (let i = 0; i < MAX_BATCHES_PER_RUN; i++) {
      const batch = await this.claimBatch(noticeId, now);
      if (batch === null) break; // aviso apagado ou cancelado no meio
      if (batch.pending === 0) break;
      await this.send(noticeId, batch.claimed);
    }
    await this.finish(noticeId, now);
  }

  /** Toma o aviso para envio. Confere de novo loja, limite ligado e janela; devolve false quando não há o que enviar agora. */
  private async start(noticeId: string, now: Date): Promise<boolean> {
    const window = String(await this.params.get('aviso_loja_janela'));
    return this.db.transaction(async (tx) => {
      const [notice] = await tx.select().from(storeNotices).where(eq(storeNotices.id, noticeId)).for('update', { skipLocked: true });
      if (!notice) return false;
      if (notice.status === 'sending') {
        if (notice.leaseUntil && notice.leaseUntil >= now) return false;
        await tx.update(storeNotices).set({ leaseUntil: new Date(now.getTime() + LEASE_MS) }).where(eq(storeNotices.id, noticeId));
        return true;
      }
      if (notice.status !== 'scheduled' || !notice.scheduledFor || notice.scheduledFor > now) return false;
      const [store] = await tx.select({ status: stores.status }).from(stores).where(eq(stores.id, notice.storeId));
      if (notice.removedAt || store?.status !== 'approved') {
        await tx.update(storeNotices).set({ status: 'cancelled' }).where(eq(storeNotices.id, noticeId));
        return false;
      }
      const published = { publishedAt: now, expiresAt: new Date(now.getTime() + NOTICE_TTL_MS) };
      const limit = await this.limits.ensure(tx, notice.storeId);
      // DEC-156: envio desligado (ou zerado) bloqueia só o push; o aviso vai para a página e não conta.
      if (!limit.enabled || limit.perDay === 0) {
        await tx.update(storeNotices).set({ status: 'page_only', ...published }).where(eq(storeNotices.id, noticeId));
        return false;
      }
      const at = nextSendAt(now, window);
      if (at > now) {
        // A varredura chegou depois do fim da janela: passa para a próxima abertura (e conta no dia em que sair).
        await tx.update(storeNotices).set({ scheduledFor: at, pushDay: spDay(at) }).where(eq(storeNotices.id, noticeId));
        return false;
      }
      await tx.update(storeNotices).set({ status: 'sending', pushDay: spDay(now), leaseUntil: new Date(now.getTime() + LEASE_MS), ...published }).where(eq(storeNotices.id, noticeId));
      const followers = await this.follows.activeFollowers(tx, notice.storeId);
      for (let i = 0; i < followers.length; i += 1_000) {
        await tx.insert(storeNoticeRecipients).values(followers.slice(i, i + 1_000).map((userId) => ({ noticeId, userId }))).onConflictDoNothing();
      }
      return true;
    });
  }

  /**
   * Marca um lote ANTES de enviar, sob trava global do envio (os tetos por cliente somam todas as lojas e não podem correr em paralelo).
   * Quem desativou fica de fora (WB-413 C4); quem já bateu o teto do dia ou da semana fica só com a página (RN-T19).
   */
  private async claimBatch(noticeId: string, now: Date): Promise<{ pending: number; claimed: Claimed[] } | null> {
    const caps = await this.limits.clientCaps();
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('store-notice-dispatch'))`);
      const [notice] = await tx.select({ status: storeNotices.status, removedAt: storeNotices.removedAt, storeId: storeNotices.storeId }).from(storeNotices).where(eq(storeNotices.id, noticeId));
      if (!notice || notice.status !== 'sending') return null;
      if (notice.removedAt) {
        await tx.update(storeNoticeRecipients).set({ status: 'skipped' }).where(and(eq(storeNoticeRecipients.noticeId, noticeId), eq(storeNoticeRecipients.status, 'pending')));
        return null;
      }
      const rows = await tx.select({ userId: storeNoticeRecipients.userId }).from(storeNoticeRecipients).where(and(eq(storeNoticeRecipients.noticeId, noticeId), eq(storeNoticeRecipients.status, 'pending'))).limit(BATCH);
      if (rows.length === 0) return { pending: 0, claimed: [] };
      await tx.update(storeNotices).set({ leaseUntil: new Date(now.getTime() + LEASE_MS) }).where(eq(storeNotices.id, noticeId));
      const ids = rows.map((r) => r.userId);
      const claimed = await this.classify(tx, noticeId, notice.storeId, ids, caps, now);
      return { pending: rows.length, claimed };
    });
  }

  private async classify(tx: Tx, noticeId: string, storeId: string, ids: string[], caps: { perDay: number; perWeek: number }, now: Date): Promise<Claimed[]> {
    const following = new Set(
      (
        await tx
          .select({ userId: storeFollows.userId })
          .from(storeFollows)
          .innerJoin(users, eq(users.id, storeFollows.userId))
          .where(and(eq(storeFollows.storeId, storeId), inArray(storeFollows.userId, ids), isNull(storeFollows.unfollowedAt), eq(users.status, 'active')))
      ).map((r) => r.userId),
    );
    const w = windowsOf(now);
    const dayStart = spMidnight(w.day);
    const received = new Map(
      (
        await tx
          .select({ userId: storeNoticeRecipients.userId, week: count(), day: sql<number>`count(*) filter (where ${storeNoticeRecipients.sentAt} >= ${dayStart.toISOString()}::timestamptz)::int` })
          .from(storeNoticeRecipients)
          .where(and(inArray(storeNoticeRecipients.userId, ids), eq(storeNoticeRecipients.status, 'sent'), gte(storeNoticeRecipients.sentAt, spMidnight(w.weekStart))))
          .groupBy(storeNoticeRecipients.userId)
      ).map((r) => [r.userId, r]),
    );
    const devices = await tx.select({ id: pushDevices.id, userId: pushDevices.userId, token: pushDevices.token }).from(pushDevices).where(and(inArray(pushDevices.userId, ids), isNull(pushDevices.disabledAt)));
    const byUser = new Map<string, { id: string; token: string }[]>();
    for (const d of devices) byUser.set(d.userId, [...(byUser.get(d.userId) ?? []), { id: d.id, token: d.token }]);

    const groups: Record<'sent' | 'capped' | 'no_device' | 'unfollowed', string[]> = { sent: [], capped: [], no_device: [], unfollowed: [] };
    for (const userId of ids) {
      const got = received.get(userId);
      if (!following.has(userId)) groups.unfollowed.push(userId);
      else if ((got?.day ?? 0) >= caps.perDay || (got?.week ?? 0) >= caps.perWeek) groups.capped.push(userId);
      else if (!byUser.has(userId)) groups.no_device.push(userId);
      else groups.sent.push(userId);
    }
    for (const [status, list] of Object.entries(groups) as [keyof typeof groups, string[]][]) {
      if (list.length === 0) continue;
      await tx
        .update(storeNoticeRecipients)
        .set({ status, ...(status === 'sent' ? { sentAt: now } : {}) })
        .where(and(eq(storeNoticeRecipients.noticeId, noticeId), inArray(storeNoticeRecipients.userId, list)));
    }
    return groups.sent.map((userId) => ({ userId, devices: byUser.get(userId)! }));
  }

  /** Chamada ao provedor FORA de transação. Quem não teve nenhum aparelho aceito volta como `failed` (não conta para o teto dele). */
  private async send(noticeId: string, claimed: Claimed[]): Promise<void> {
    if (claimed.length === 0) return;
    const [info] = await this.db.select({ text: storeNotices.text, storeId: storeNotices.storeId, storeName: stores.name }).from(storeNotices).innerJoin(stores, eq(stores.id, storeNotices.storeId)).where(eq(storeNotices.id, noticeId));
    const messages = claimed.flatMap((c) => c.devices.map((d) => ({ userId: c.userId, deviceId: d.id, to: d.token })));
    const results = await this.push
      .send(messages.map((m) => ({ to: m.to, title: info!.storeName ?? 'Webag', body: info!.text, data: { type: 'store_notice', storeId: info!.storeId, noticeId } })))
      .catch(() => messages.map(() => ({ ok: false, invalidToken: false })));
    const delivered = new Set(messages.filter((_, i) => results[i]?.ok).map((m) => m.userId));
    const failed = claimed.map((c) => c.userId).filter((u) => !delivered.has(u));
    if (failed.length > 0) await this.db.update(storeNoticeRecipients).set({ status: 'failed', sentAt: null }).where(and(eq(storeNoticeRecipients.noticeId, noticeId), inArray(storeNoticeRecipients.userId, failed)));
    const dead = messages.filter((_, i) => results[i]?.invalidToken).map((m) => m.deviceId);
    if (dead.length > 0) await this.db.update(pushDevices).set({ disabledAt: new Date() }).where(inArray(pushDevices.id, dead));
  }

  /** Sem destinatário pendente, o aviso fecha: saiu push = conta; só falha ou ninguém para receber = não conta (RN-T18). */
  private async finish(noticeId: string, now: Date): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [notice] = await tx.select({ status: storeNotices.status }).from(storeNotices).where(eq(storeNotices.id, noticeId)).for('update');
      if (notice?.status !== 'sending') return;
      const rows = await tx.select({ status: storeNoticeRecipients.status, n: count() }).from(storeNoticeRecipients).where(eq(storeNoticeRecipients.noticeId, noticeId)).groupBy(storeNoticeRecipients.status);
      const of = (status: string): number => rows.find((r) => r.status === status)?.n ?? 0;
      if (of('pending') > 0) {
        await tx.update(storeNotices).set({ recipientsCount: of('sent'), leaseUntil: null }).where(eq(storeNotices.id, noticeId));
        return;
      }
      const status = of('sent') > 0 ? 'sent' : of('failed') > 0 ? 'failed' : 'page_only';
      await tx.update(storeNotices).set({ status, recipientsCount: of('sent'), sentAt: status === 'sent' ? now : null, leaseUntil: null }).where(eq(storeNotices.id, noticeId));
    });
  }
}
