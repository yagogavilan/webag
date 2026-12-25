import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import type { RequestContext } from '../../platform/auth/decorators.js';
import { DRIZZLE, type Db } from '../../platform/database/database.module.js';
import { errors } from '../../platform/http/app-error.js';
import { AuditService, ParametersService } from '../admin/index.js';
import { users } from '../identity/db/schema.js';
import { orders } from './db/schema.js';
import { ACTIVE_STATUSES } from './domain/state.js';
import { OrdersService } from './orders.service.js';

/** WB-404 C3 e C5 / RN-T09: não comparecimentos do cliente no modo direto e o desbloqueio pelo admin (com motivo, auditado). */
@Injectable()
export class DirectStandingService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly params: ParametersService,
    private readonly audit: AuditService,
    private readonly orders: OrdersService,
  ) {}

  async standing(userId: string) {
    const [user] = await this.db.select({ id: users.id }).from(users).where(eq(users.id, userId));
    if (!user) throw errors.notFound('Usuário não encontrado.');
    const [limit, counting, [open], rows] = await Promise.all([
      this.params.getNumber('nao_comparecimento_bloqueio'),
      this.orders.noShowCount(userId),
      this.db.select({ n: count() }).from(orders).where(and(eq(orders.userId, userId), eq(orders.settlement, 'direct'), inArray(orders.status, [...ACTIVE_STATUSES]))),
      this.db.select({ orderId: orders.id, number: orders.number, reason: orders.noShowReason, at: orders.noShowAt, waivedAt: orders.noShowWaivedAt }).from(orders).where(and(eq(orders.userId, userId), isNotNull(orders.noShowAt))).orderBy(desc(orders.noShowAt)).limit(50),
    ]);
    return {
      blocked: counting >= limit,
      limit,
      openOrders: open?.n ?? 0,
      occurrences: rows.map((r) => ({ orderId: r.orderId, number: r.number, reason: r.reason!, at: r.at!.toISOString(), waivedAt: r.waivedAt?.toISOString() ?? null })),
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
