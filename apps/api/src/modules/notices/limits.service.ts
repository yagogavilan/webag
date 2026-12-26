import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, like, sql } from 'drizzle-orm';
import type { RequestContext } from '../../platform/auth/decorators.js';
import { DRIZZLE, type Db, type DbOrTx, type Tx } from '../../platform/database/database.module.js';
import { errors } from '../../platform/http/app-error.js';
import { decodeCursor, encodeCursor, parseLimit } from '../../platform/http/pagination.js';
import { AuditService, ParametersService } from '../admin/index.js';
import { auditLog } from '../admin/db/schema.js';
import { users } from '../identity/db/schema.js';
import { stores } from '../stores/db/schema.js';
import { COUNTING_STATUSES, storeNoticeDefaults, storeNoticeLimits, storeNotices } from './db/schema.js';
import { windowsOf } from './domain/calendar.js';
import { invalidLimitField, pushState, type Limits, type Usage } from './domain/quota.js';
import { FollowsService } from './follows.service.js';

/** RN-T17: padrão `[HIPÓTESE]` enquanto o admin não grava outro. */
export const DEFAULT_LIMITS: Limits = { perDay: 1, perWeek: 2, perMonth: 8 };
export type StoreLimitRow = typeof storeNoticeLimits.$inferSelect;

const limitsOf = (row: Limits): Limits => ({ perDay: row.perDay, perWeek: row.perWeek, perMonth: row.perMonth });

/**
 * WB-419 / DEC-149/156: limites por loja. A linha da loja é criada com o padrão em vigor (loja nova nasce DESLIGADA); mudar o padrão
 * materializa antes as lojas aprovadas que ainda não têm linha, então "as atuais não mudam".
 */
@Injectable()
export class NoticeLimitsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly audit: AuditService,
    private readonly follows: FollowsService,
    private readonly params: ParametersService,
  ) {}

  async defaults(exec: DbOrTx = this.db): Promise<Limits> {
    const [row] = await exec.select().from(storeNoticeDefaults).where(eq(storeNoticeDefaults.id, 1));
    return row ? limitsOf(row) : DEFAULT_LIMITS;
  }

  /** Linha da loja (criada desligada, com o padrão, se ainda não existir). */
  async ensure(exec: DbOrTx, storeId: string): Promise<StoreLimitRow> {
    const [found] = await exec.select().from(storeNoticeLimits).where(eq(storeNoticeLimits.storeId, storeId));
    if (found) return found;
    await exec.insert(storeNoticeLimits).values({ storeId, ...(await this.defaults(exec)) }).onConflictDoNothing();
    const [row] = await exec.select().from(storeNoticeLimits).where(eq(storeNoticeLimits.storeId, storeId));
    return row!;
  }

  /** Leitura sem gravar: loja ainda não aprovada vê o padrão atual, sem fixar a linha antes da aprovação. */
  async view(storeId: string): Promise<Pick<StoreLimitRow, 'enabled' | 'perDay' | 'perWeek' | 'perMonth' | 'offerAcceptedAt'>> {
    const [store] = await this.db.select({ status: stores.status }).from(stores).where(eq(stores.id, storeId));
    if (store?.status === 'approved' || store?.status === 'suspended') return this.ensure(this.db, storeId);
    const [row] = await this.db.select().from(storeNoticeLimits).where(eq(storeNoticeLimits.storeId, storeId));
    return row ?? { enabled: false, offerAcceptedAt: null, ...(await this.defaults()) };
  }

  private async materializeApproved(exec: DbOrTx): Promise<void> {
    const d = await this.defaults(exec);
    await exec.execute(sql`
      insert into store_notice_limits (store_id, per_day, per_week, per_month)
      select s.id, ${d.perDay}::int, ${d.perWeek}::int, ${d.perMonth}::int from stores s where s.status in ('approved', 'suspended')
      on conflict (store_id) do nothing`);
  }

  /** Avisos que contam nas três janelas do dia de referência (RN-T17: calendário de São Paulo). */
  async usage(exec: DbOrTx, storeId: string, at: Date): Promise<Usage> {
    return (await this.usageFor(exec, [storeId], at)).get(storeId) ?? { day: 0, week: 0, month: 0 };
  }

  private async usageFor(exec: DbOrTx, storeIds: string[], at: Date): Promise<Map<string, Usage>> {
    if (storeIds.length === 0) return new Map();
    const w = windowsOf(at);
    const rows = await exec
      .select({
        storeId: storeNotices.storeId,
        day: sql<number>`count(*) filter (where ${storeNotices.pushDay} = ${w.day}::date)::int`,
        week: sql<number>`count(*) filter (where ${storeNotices.pushDay} between ${w.weekStart}::date and ${w.weekEnd}::date)::int`,
        month: sql<number>`count(*) filter (where ${storeNotices.pushDay} between ${w.monthStart}::date and ${w.monthEnd}::date)::int`,
      })
      .from(storeNotices)
      .where(and(inArray(storeNotices.storeId, storeIds), inArray(storeNotices.status, [...COUNTING_STATUSES])))
      .groupBy(storeNotices.storeId);
    return new Map(rows.map((r) => [r.storeId, { day: r.day, week: r.week, month: r.month }]));
  }

  // ------------------------------------------------------------------ admin

  private item(store: { id: string; name: string | null; status: string }, row: StoreLimitRow, usage: Usage, followers: number) {
    return {
      storeId: store.id,
      storeName: store.name ?? '',
      storeStatus: store.status,
      enabled: row.enabled,
      ...limitsOf(row),
      usage,
      state: pushState(row.enabled, row, usage),
      followers,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  async list(query: { cursor?: string | undefined; limit?: string | undefined }) {
    await this.materializeApproved(this.db);
    const limit = parseLimit(query.limit);
    const cursor = decodeCursor<{ name: string; id: string }>(query.cursor);
    const rows = await this.db
      .select({ store: { id: stores.id, name: stores.name, status: stores.status }, row: storeNoticeLimits })
      .from(storeNoticeLimits)
      .innerJoin(stores, eq(stores.id, storeNoticeLimits.storeId))
      .where(and(inArray(stores.status, ['approved', 'suspended']), cursor ? sql`(coalesce(${stores.name}, ''), ${stores.id}) > (${String(cursor.name)}, ${String(cursor.id)}::uuid)` : undefined))
      .orderBy(asc(sql`coalesce(${stores.name}, '')`), asc(stores.id))
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    const usage = await this.usageFor(this.db, page.map((r) => r.store.id), new Date());
    const data = await Promise.all(page.map(async (r) => this.item(r.store, r.row, usage.get(r.store.id) ?? { day: 0, week: 0, month: 0 }, await this.follows.count(r.store.id))));
    const last = page.at(-1);
    const [totals] = await this.db
      .select({ total: count(), enabled: sql<number>`count(*) filter (where ${storeNoticeLimits.enabled})::int` })
      .from(storeNoticeLimits)
      .innerJoin(stores, eq(stores.id, storeNoticeLimits.storeId))
      .where(inArray(stores.status, ['approved', 'suspended']));
    return { data, nextCursor: rows.length > limit && last ? encodeCursor({ name: last.store.name ?? '', id: last.store.id }) : null, totalStores: totals?.total ?? 0, enabledStores: totals?.enabled ?? 0 };
  }

  private async storeOr404(exec: DbOrTx, storeId: string) {
    const [store] = await exec.select({ id: stores.id, name: stores.name, status: stores.status }).from(stores).where(eq(stores.id, storeId));
    if (!store || (store.status !== 'approved' && store.status !== 'suspended')) throw errors.notFound('Loja não encontrada.');
    return store;
  }

  /** Alterações de limite (WB-419 C6): vêm da trilha de auditoria append-only (quem, quando, antes e depois). */
  private async changes(targetType: 'store' | 'store_notice_defaults', targetId: string) {
    const rows = await this.db
      .select({ entry: auditLog, actorName: users.name })
      .from(auditLog)
      .leftJoin(users, eq(users.id, auditLog.actorId))
      .where(and(eq(auditLog.targetType, targetType), eq(auditLog.targetId, targetId), like(auditLog.action, 'store_notice%')))
      .orderBy(desc(auditLog.id))
      .limit(50);
    return rows.map(({ entry, actorName }) => ({ at: entry.at.toISOString(), actorName: actorName ?? null, action: entry.action, before: entry.before, after: entry.after, reason: entry.reason }));
  }

  async detail(storeId: string) {
    const store = await this.storeOr404(this.db, storeId);
    const row = await this.ensure(this.db, storeId);
    const item = this.item(store, row, await this.usage(this.db, storeId, new Date()), await this.follows.count(storeId));
    return { ...item, clientCaps: await this.clientCaps(), sends: await this.sends(storeId), changes: await this.changes('store', storeId) };
  }

  /** Os últimos envios e publicações da loja, inclusive apagados (quando, quem, texto, situação, quantos receberam). */
  private async sends(storeId: string) {
    const rows = await this.db
      .select({ n: storeNotices, author: users.name })
      .from(storeNotices)
      .innerJoin(users, eq(users.id, storeNotices.authorUserId))
      .where(eq(storeNotices.storeId, storeId))
      .orderBy(desc(storeNotices.createdAt))
      .limit(50);
    return rows.map(({ n, author }) => ({ id: n.id, createdAt: n.createdAt.toISOString(), authorName: author.trim().split(/\s+/)[0] ?? null, text: n.text, status: n.status, recipients: n.recipientsCount, removedAt: n.removedAt?.toISOString() ?? null, removedBy: n.removedBy }));
  }

  async clientCaps(): Promise<{ perDay: number; perWeek: number }> {
    return { perDay: await this.params.getNumber('aviso_cliente_max_dia'), perWeek: await this.params.getNumber('aviso_cliente_max_semana') };
  }

  /** WB-419 C1/C3: só o super admin; vale na hora; cada mudança na auditoria. */
  async update(storeId: string, patch: { enabled?: boolean | undefined; perDay?: number | undefined; perWeek?: number | undefined; perMonth?: number | undefined }, ctx: RequestContext) {
    await this.db.transaction(async (tx: Tx) => {
      await this.storeOr404(tx, storeId);
      await this.ensure(tx, storeId);
      const [before] = await tx.select().from(storeNoticeLimits).where(eq(storeNoticeLimits.storeId, storeId)).for('update');
      const next = { enabled: patch.enabled ?? before!.enabled, perDay: patch.perDay ?? before!.perDay, perWeek: patch.perWeek ?? before!.perWeek, perMonth: patch.perMonth ?? before!.perMonth };
      const bad = invalidLimitField(next);
      if (bad) throw errors.validation([bad]);
      const changed = (['enabled', 'perDay', 'perWeek', 'perMonth'] as const).filter((k) => next[k] !== before![k]);
      if (changed.length === 0) return;
      await tx.update(storeNoticeLimits).set({ ...next, updatedAt: new Date(), updatedBy: ctx.principal?.userId ?? null }).where(eq(storeNoticeLimits.storeId, storeId));
      await this.audit.record(tx, ctx, {
        action: 'store_notice_limits.update',
        targetType: 'store',
        targetId: storeId,
        storeId,
        before: Object.fromEntries(changed.map((k) => [k, before![k]])),
        after: Object.fromEntries(changed.map((k) => [k, next[k]])),
      });
    });
    return this.detail(storeId);
  }

  async defaultsView() {
    return { ...(await this.defaults()), enabled: false as const, clientCaps: await this.clientCaps(), changes: await this.changes('store_notice_defaults', '1') };
  }

  async setDefaults(input: Limits, ctx: RequestContext) {
    const bad = invalidLimitField(input);
    if (bad) throw errors.validation([bad]);
    await this.db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('store-notice-defaults'))`);
      const before = await this.defaults(tx);
      await this.materializeApproved(tx); // as lojas de hoje ficam com o padrão antigo
      const values = { ...input, updatedAt: new Date(), updatedBy: ctx.principal?.userId ?? null };
      await tx.insert(storeNoticeDefaults).values({ id: 1, ...values }).onConflictDoUpdate({ target: storeNoticeDefaults.id, set: values });
      await this.audit.record(tx, ctx, { action: 'store_notice_defaults.update', targetType: 'store_notice_defaults', targetId: '1', before: { ...before }, after: { ...input } });
    });
    return this.defaultsView();
  }
}
