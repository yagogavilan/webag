import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { RequestContext } from '../../platform/auth/decorators.js';
import { DRIZZLE, type Db } from '../../platform/database/database.module.js';
import { errors } from '../../platform/http/app-error.js';
import { AuditService, ParametersService } from '../admin/index.js';
import { users } from '../identity/db/schema.js';
import { stores } from '../stores/db/schema.js';
import { orders } from './db/schema.js';
import { ACTIVE_STATUSES } from './domain/state.js';

const COUNTING_WINDOW_MS = 30 * 86_400_000;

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
      await this.audit.record(tx, ctx, { action: 'user.direct_orders_unblock', targetType: 'user', targetId: userId, reason, after: { waivedOrders: waived.map((w) => w.id) } });
    });
    return this.standing(userId);
  }
}
