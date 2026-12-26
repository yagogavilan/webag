import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { RequestContext } from '../../platform/auth/decorators.js';
import { DRIZZLE, type Db } from '../../platform/database/database.module.js';
import { errors } from '../../platform/http/app-error.js';
import { decodeCursor, encodeCursor, parseLimit } from '../../platform/http/pagination.js';
import { maskEmail, maskName } from '../../platform/http/pii-mask.js';
import { AuditService, ParametersService } from '../admin/index.js';
import { users } from '../identity/db/schema.js';
import { stores } from '../stores/db/schema.js';
import { orders } from './db/schema.js';
import { ACTIVE_STATUSES } from './domain/state.js';

const COUNTING_WINDOW_MS = 30 * 86_400_000;
const UNBLOCK_ACTION = 'user.direct_orders_unblock';

/**
 * WB-404 C3 e C5 / RN-T09 / SEC-235: não comparecimentos do cliente no modo direto, o pedido de revisão dele e o desbloqueio pelo admin (com
 * motivo, auditado). O bloqueio automático vale por loja.
 */
@Injectable()
export class DirectStandingService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly params: ParametersService,
    private readonly audit: AuditService,
  ) {}

  /** DEC-160: clientes bloqueados hoje em ao menos uma loja (mesma regra do checkout), a falta mais recente primeiro. Dados mascarados. */
  async blocked(query: { cursor?: string | undefined; limit?: unknown }) {
    const limit = parseLimit(query.limit);
    const cursor = decodeCursor<{ at: string; id: string }>(query.cursor);
    const atLeast = await this.params.getNumber('nao_comparecimento_bloqueio');
    const res = await this.db.execute<{ user_id: string; name: string; email: string; last_at: string; review: boolean; stores: { storeId: string; storeName: string; occurrences: number }[] }>(sql`
      with blocked as (
        select o.user_id, o.store_id, count(*)::int as n, max(o.no_show_at) as last_at, bool_or(o.no_show_review_requested_at is not null) as review
          from orders o
         where o.no_show_at is not null and o.no_show_waived_at is null and o.no_show_at > now() - interval '30 days'
         group by o.user_id, o.store_id
        having count(*) >= ${atLeast}::int)
      select b.user_id, u.name, u.email, max(b.last_at)::text as last_at, bool_or(b.review) as review,
             json_agg(json_build_object('storeId', b.store_id, 'storeName', coalesce(s.name, ''), 'occurrences', b.n) order by s.name, b.store_id) as stores
        from blocked b
        join users u on u.id = b.user_id
        join stores s on s.id = b.store_id
       group by b.user_id, u.name, u.email
      ${cursor ? sql`having (max(b.last_at), b.user_id) < (${cursor.at}::timestamptz, ${cursor.id}::uuid)` : sql``}
       order by max(b.last_at) desc, b.user_id desc
       limit ${limit + 1}`);
    const page = res.rows.slice(0, limit);
    const last = page.at(-1);
    return {
      data: page.map((r) => ({ userId: r.user_id, name: maskName(r.name), emailMasked: maskEmail(r.email), blockedStores: r.stores, lastOccurrenceAt: new Date(r.last_at).toISOString(), reviewRequested: r.review })),
      nextCursor: res.rows.length > limit && last ? encodeCursor({ at: last.last_at, id: last.user_id }) : null,
      limit: atLeast,
    };
  }

  /**
   * DEC-165: histórico dos desbloqueios, de TODOS os autores, para quem já vê a lista de bloqueados (a trilha de auditoria só mostra aos
   * demais perfis as próprias ações). Sai só o recorte do desbloqueio, com o cliente mascarado; mais recente primeiro.
   */
  async unblocked(query: { cursor?: string | undefined; limit?: unknown }) {
    const page = await this.audit.search({ action: UNBLOCK_ACTION, ...(query.cursor ? { cursor: query.cursor } : {}), limit: query.limit });
    const ids = page.data.map((row) => row.targetId!);
    const found = ids.length > 0 ? await this.db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(inArray(users.id, ids)) : [];
    const byId = new Map(found.map((u) => [u.id, u]));
    return {
      data: page.data.map((row) => ({
        id: row.id,
        userId: row.targetId!,
        name: maskName(byId.get(row.targetId!)?.name),
        emailMasked: maskEmail(byId.get(row.targetId!)?.email),
        unblockedAt: row.at.toISOString(),
        unblockedByName: row.actorName,
        reason: row.reason,
        waivedOrders: Array.isArray(row.after?.waivedOrders) ? row.after.waivedOrders.length : 0,
      })),
      nextCursor: page.nextCursor,
    };
  }

  async standing(userId: string) {
    const [user] = await this.db.select({ id: users.id }).from(users).where(eq(users.id, userId));
    if (!user) throw errors.notFound('Usuário não encontrado.');
    const [limit, [open], rows] = await Promise.all([
      this.params.getNumber('nao_comparecimento_bloqueio'),
      this.db.select({ n: count() }).from(orders).where(and(eq(orders.userId, userId), eq(orders.settlement, 'direct'), inArray(orders.status, [...ACTIVE_STATUSES]))),
      this.db
        .select({ orderId: orders.id, number: orders.number, storeId: orders.storeId, storeName: stores.name, reason: orders.noShowReason, at: orders.noShowAt, waivedAt: orders.noShowWaivedAt, reviewRequestedAt: orders.noShowReviewRequestedAt, reviewNote: orders.noShowReviewNote })
        .from(orders)
        .innerJoin(stores, eq(stores.id, orders.storeId))
        .where(and(eq(orders.userId, userId), isNotNull(orders.noShowAt)))
        .orderBy(desc(orders.noShowAt))
        .limit(50),
    ]);
    const counting = new Map<string, { storeId: string; storeName: string; n: number }>();
    const since = Date.now() - COUNTING_WINDOW_MS;
    for (const row of rows) {
      if (row.waivedAt || row.at!.getTime() <= since) continue;
      const entry = counting.get(row.storeId) ?? { storeId: row.storeId, storeName: row.storeName ?? '', n: 0 };
      entry.n += 1;
      counting.set(row.storeId, entry);
    }
    const blockedStores = [...counting.values()].filter((s) => s.n >= limit).map(({ storeId, storeName }) => ({ storeId, storeName }));
    return {
      blocked: blockedStores.length > 0,
      blockedStores,
      limit,
      openOrders: open?.n ?? 0,
      occurrences: rows.map((r) => ({ orderId: r.orderId, number: r.number, storeId: r.storeId, storeName: r.storeName ?? '', reason: r.reason!, at: r.at!.toISOString(), waivedAt: r.waivedAt?.toISOString() ?? null, reviewRequestedAt: r.reviewRequestedAt?.toISOString() ?? null, reviewNote: r.reviewNote })),
    };
  }

  /** Desfaz TODAS as ocorrências que ainda contam. Repetir não muda nada (idempotente). */
  async unblock(userId: string, reason: string, ctx: RequestContext) {
    await this.standing(userId); // 404 antes de escrever
    await this.db.transaction(async (tx) => {
      const waived = await tx
        .update(orders)
        .set({ noShowWaivedAt: new Date(), noShowWaivedBy: ctx.principal?.userId ?? null })
        .where(and(eq(orders.userId, userId), isNull(orders.noShowWaivedAt), sql`${orders.noShowAt} is not null`))
        .returning({ id: orders.id });
      if (waived.length === 0) return;
      await this.audit.record(tx, ctx, { action: UNBLOCK_ACTION, targetType: 'user', targetId: userId, reason, after: { waivedOrders: waived.map((w) => w.id) } });
    });
    return this.standing(userId);
  }
}
