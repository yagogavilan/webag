import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gte, lt, sql } from 'drizzle-orm';
import { DRIZZLE, type Db } from '../../platform/database/database.module.js';
import { decodeCursor, encodeCursor, parseLimit, timestampCursorBefore, timestampOrderDesc, type Page } from '../../platform/http/pagination.js';
import { FeatureFlagsService, ParametersService } from '../admin/index.js';
import { orders } from '../orders/db/schema.js';
import { PAID_STATUSES } from '../orders/domain/state.js';
import { directResultCents, directSituation, simulatedCommissionCents } from './domain/direct.js';

const money = (amount: number) => ({ amount, currency: 'BRL' as const });
/** Dia civil de Brasília: `from` e `to` inclusivos (o fim vira o início do dia seguinte). */
export const dayStart = (day: string): Date => new Date(`${day}T00:00:00-03:00`);
export const dayAfter = (day: string): Date => new Date(dayStart(day).getTime() + 86_400_000);

export type PayoutStatus = 'pending' | 'in_grace' | 'released' | 'direct';
/** `direct` = vendas do teste (sem pagamento no app); `in_app` = reais. Nunca somadas. */
export type Settlement = 'in_app' | 'direct';
export interface StatementLine {
  orderId: string;
  number: string;
  paidAt: string;
  orderStatus: string;
  gross: ReturnType<typeof money>;
  commission: ReturnType<typeof money>;
  providerFee: ReturnType<typeof money>;
  refunds: ReturnType<typeof money>;
  net: ReturnType<typeof money>;
  payoutStatus: PayoutStatus;
  settlement: 'in_app' | 'direct';
  /** ADR-021: comissão calculada e NÃO cobrada (pedido sem pagamento no app). */
  commissionSimulated: boolean;
  deliveryFee: ReturnType<typeof money>;
}

/**
 * Financeiro da loja (RN-10, RN-13). "Vendas" = itens menos cupom da loja (a taxa de entrega e a de serviço são da Webag e não
 * entram). Comissão, tarifa do provedor, estornos e líquido vêm do LEDGER (a fonte da verdade), não de campos soltos do pedido.
 * Em split o dinheiro cai direto na conta do lojista e a liberação segue o provedor: `payoutStatus` é INFORMATIVO (a Webag não
 * retém nem repassa, DEC-016): `pending` = pedido ainda não entregue, `in_grace` = entregue há menos de `repasse_carencia_dias`,
 * `released` = passou a carência.
 */
@Injectable()
export class StoreFinanceService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly params: ParametersService,
    private readonly flags: FeatureFlagsService,
  ) {}

  private paid = sql`${orders.status} in (${sql.join(PAID_STATUSES.map((s) => sql`${s}`), sql`, `)}) and ${orders.paidAt} is not null`;
  /** Extrato e resumo (I6): todo pedido pago no período, também o cancelado depois (a tarifa do provedor não volta e entra no líquido). */
  private everPaid = sql`${orders.paidAt} is not null`;

  /** `settlement` pedido ou o do modo de pagamento de agora (DEC-161). */
  private async selected(settlement: Settlement | undefined): Promise<Settlement> {
    return settlement ?? this.flags.currentSettlement();
  }

  /** Vendas do período sem comissão nem líquido: vale para quem tem `sales_values` (funcionário com permissão). */
  async sales(storeId: string, from: string, to: string, settlement?: Settlement) {
    const selected = await this.selected(settlement);
    const rows = await this.db
      .select({ settlement: orders.settlement, n: sql<number>`count(*)::int`, gross: sql<number>`coalesce(sum(${orders.subtotalCents} - ${orders.storeCouponCents}), 0)::int` })
      .from(orders)
      .where(and(eq(orders.storeId, storeId), this.paid, gte(orders.paidAt, dayStart(from)), lt(orders.paidAt, dayAfter(to))))
      .groupBy(orders.settlement);
    const of = (which: Settlement) => {
      const row = rows.find((r) => r.settlement === which);
      return { orders: row?.n ?? 0, gross: row?.gross ?? 0 };
    };
    const { orders: n, gross } = of(selected);
    const block = (b: { orders: number; gross: number }) => ({ orders: b.orders, gross: money(b.gross) });
    return { period: { from, to }, settlement: selected, orders: n, gross: money(gross), averageTicket: money(n === 0 ? 0 : Math.round(gross / n)), test: block(of('direct')), real: block(of('in_app')) };
  }

  /**
   * W.6: ranking dos mais vendidos do período (Início do lojista): por produto, unidades e "você recebe" (a parte do líquido do pedido, antes da
   * tarifa do provedor, proporcional à participação do item no subtotal: itens - cupom da loja - comissão, DEC-036a). Mesmos pedidos de `sales`
   * (pagos e não cancelados, por data de pagamento). Nome e imagem são os da venda mais recente (o item é snapshot).
   */
  async topProducts(storeId: string, from: string, to: string, limit: number, settlement?: Settlement) {
    const selected = await this.selected(settlement);
    const res = await this.db.execute<{ product_id: string; name: string; image: Record<string, string> | null; units: number; receive: number }>(sql`
      select oi.product_id, (array_agg(oi.name order by o.paid_at desc))[1] as name, (array_agg(oi.image order by o.paid_at desc))[1] as image,
             sum(oi.quantity)::int as units,
             round(sum(oi.line_total_cents::numeric * coalesce((o.finance->>'merchantNetBeforeProviderFeeCents')::numeric, o.subtotal_cents - o.store_coupon_cents) / nullif(o.subtotal_cents, 0)))::int as receive
      from order_items oi
      join orders o on o.id = oi.order_id
      where o.store_id = ${storeId}::uuid and o.paid_at is not null and o.settlement = ${selected}
        and o.status in (${sql.join(PAID_STATUSES.map((st) => sql`${st}`), sql`, `)})
        and o.paid_at >= ${dayStart(from).toISOString()}::timestamptz and o.paid_at < ${dayAfter(to).toISOString()}::timestamptz
      group by oi.product_id
      order by units desc, receive desc, name
      limit ${limit}`);
    return { period: { from, to }, settlement: selected, data: res.rows.map((r) => ({ productId: r.product_id, name: r.name, image: { urls: r.image ?? {} }, units: r.units, youReceive: money(r.receive ?? 0) })) };
  }

  /**
   * Série de vendas por dia civil de Brasília para o gráfico do painel: um ponto por dia do período (dia sem venda = zero), com a
   * MESMA definição de "vendas" do resumo (itens menos cupom da loja, pedidos pagos por data de pagamento). A soma da série é igual
   * ao `sales` do mesmo período.
   */
  async salesDaily(storeId: string, from: string, to: string, settlement?: Settlement) {
    const selected = await this.selected(settlement);
    const res = await this.db.execute<{ date: string; orders: number; gross: number }>(sql`
      with days as (select generate_series(${from}::date, ${to}::date, interval '1 day')::date as d)
      select to_char(days.d, 'YYYY-MM-DD') as date, count(o.id)::int as orders, coalesce(sum(o.subtotal_cents - o.store_coupon_cents), 0)::int as gross
      from days
      left join orders o on o.store_id = ${storeId}::uuid and o.paid_at is not null and o.settlement = ${selected}
        and o.status in (${sql.join(PAID_STATUSES.map((st) => sql`${st}`), sql`, `)})
        and (o.paid_at at time zone 'America/Sao_Paulo')::date = days.d
      group by days.d order by days.d`);
    return {
      period: { from, to },
      settlement: selected,
      timezone: 'America/Sao_Paulo',
      data: res.rows.map((r) => ({ date: r.date, orders: r.orders, gross: money(r.gross) })),
    };
  }

  /** Visão do dono: vendas, comissão, tarifa do provedor, estornos, líquido e o que ainda está para entrar. */
  async summary(storeId: string, from: string, to: string, settlement?: Settlement) {
    const start = dayStart(from).toISOString();
    const end = dayAfter(to).toISOString();
    const carencia = await this.params.getNumber('repasse_carencia_dias');
    const [sales, ledger, receivable, simulated] = await Promise.all([
      this.sales(storeId, from, to, settlement),
      // I6: UMA definição de "líquido da loja" (a mesma do extrato e do a receber): tudo que o ledger lançou em `merchant_payable`
      // dos pedidos PAGOS no período (por data de pagamento, qualquer estado atual, inclusive cancelado), de qualquer tipo de lançamento.
      this.db.execute(sql`
        select t.kind, e.account, e.direction, coalesce(sum(e.amount_cents), 0)::int as total
        from orders o
        join ledger_transactions t on t.order_id = o.id
        join ledger_entries e on e.transaction_id = t.id
        where o.store_id = ${storeId}::uuid and o.paid_at is not null and o.paid_at >= ${start}::timestamptz and o.paid_at < ${end}::timestamptz
        group by t.kind, e.account, e.direction`),
      this.db.execute(sql`
        with net as (
          select t.order_id, sum(case when e.direction = 'credit' then e.amount_cents else -e.amount_cents end)::int as net
          from ledger_transactions t join ledger_entries e on e.transaction_id = t.id and e.account = 'merchant_payable'
          where t.store_id = ${storeId}::uuid group by t.order_id)
        select case when o.status <> 'delivered' then 'pending'
                    when o.delivered_at > now() - make_interval(days => ${carencia}::int) then 'in_grace' else 'released' end as bucket,
               coalesce(sum(n.net), 0)::int as total, count(*)::int as orders
        from net n join orders o on o.id = n.order_id
        where n.net <> 0 group by 1`),
      this.simulated(storeId, start, end),
    ]);
    const receivableRows = receivable.rows as { bucket: PayoutStatus; total: number; orders: number }[];
    const sum = (kind: string, account: string, direction: 'debit' | 'credit'): number =>
      (ledger.rows as { kind: string; account: string; direction: string; total: number }[]).filter((r) => r.kind === kind && r.account === account && r.direction === direction).reduce((a, r) => a + r.total, 0);
    const commissionCharged = sum('sale', 'commission_revenue', 'credit');
    const returnKinds = ['refund', 'coverage', 'adjustment'] as const; // `adjustment` = chargeback (I2)
    const commissionReturned = returnKinds.reduce((a, kind) => a + sum(kind, 'commission_revenue', 'debit'), 0);
    const providerFees = sum('provider_fee', 'merchant_payable', 'debit');
    const refunded = sum('refund', 'provider_clearing', 'credit') + sum('adjustment', 'provider_clearing', 'credit');
    const kinds = [...new Set((ledger.rows as { kind: string }[]).map((r) => r.kind))];
    const net = kinds.reduce((a, kind) => a + sum(kind, 'merchant_payable', 'credit') - sum(kind, 'merchant_payable', 'debit'), 0);
    const bucket = (name: PayoutStatus) => receivableRows.find((r) => r.bucket === name);
    return {
      period: { from, to },
      /** A que vendas o bloco `sales` se refere; `simulated` é sempre o teste e `commission`/`net` sempre o real. */
      settlement: sales.settlement,
      sales,
      simulated,
      commission: { charged: money(commissionCharged), returned: money(commissionReturned), net: money(commissionCharged - commissionReturned) },
      providerFees: money(providerFees),
      refunds: money(refunded),
      net: money(net),
      /** Informativo (split): o dinheiro cai na conta do Mercado Pago da loja, no prazo do provedor. */
      receivable: {
        informational: true,
        graceDays: carencia,
        pending: { orders: bucket('pending')?.orders ?? 0, amount: money(bucket('pending')?.total ?? 0) },
        inGrace: { orders: bucket('in_grace')?.orders ?? 0, amount: money(bucket('in_grace')?.total ?? 0) },
        released: { orders: bucket('released')?.orders ?? 0, amount: money(bucket('released')?.total ?? 0) },
      },
    };
  }

  /**
   * ADR-021 / RN-T04: pedidos sem pagamento no app ENTREGUES no período. Vem do snapshot do pedido (não há razão: é dinheiro que ninguém
   * cobrou) e nunca se soma à comissão, ao líquido nem ao a receber.
   */
  private async simulated(storeId: string, start: string, end: string) {
    // Mesma regra de `directResultCents` (entregue, então nunca cancelado).
    const res = await this.db.execute<{ orders: number; gross: number; delivery_fee: number; commission: number; refunds: number; result: number }>(sql`
      select count(*)::int as orders,
             coalesce(sum(o.subtotal_cents - o.store_coupon_cents), 0)::int as gross,
             coalesce(sum(o.delivery_fee_cents), 0)::int as delivery_fee,
             coalesce(sum(o.commission_cents - o.commission_returned_cents), 0)::int as commission,
             coalesce(sum(o.direct_refunded_cents), 0)::int as refunds,
             coalesce(sum(o.total_cents - o.direct_refunded_cents - o.commission_cents + o.commission_returned_cents), 0)::int as result
        from orders o
       where o.store_id = ${storeId}::uuid and o.settlement = 'direct' and o.status = 'delivered'
         and o.paid_at >= ${start}::timestamptz and o.paid_at < ${end}::timestamptz`);
    const row = res.rows[0]!;
    return { orders: row.orders, gross: money(row.gross), deliveryFee: money(row.delivery_fee), commission: money(row.commission), refunds: money(row.refunds), result: money(row.result) };
  }

  /** Extrato por pedido (mais recentes primeiro), com paginação por cursor. */
  async statement(storeId: string, from: string, to: string, query: { cursor?: string | undefined; limit?: unknown; settlement?: Settlement | undefined }): Promise<Page<StatementLine>> {
    const limit = parseLimit(query.limit);
    const cursor = decodeCursor<{ at: string; id: string }>(query.cursor);
    const rows = await this.db
      .select()
      .from(orders)
      .where(and(eq(orders.storeId, storeId), this.everPaid, this.only(query.settlement), gte(orders.paidAt, dayStart(from)), lt(orders.paidAt, dayAfter(to)), timestampCursorBefore(orders.paidAt, orders.id, cursor)))
      .orderBy(...timestampOrderDesc(orders.paidAt, orders.id))
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return { data: await this.lines(page), nextCursor: rows.length > limit && last?.paidAt ? encodeCursor({ at: last.paidAt.toISOString(), id: last.id }) : null };
  }

  /** Até 5.000 linhas mais recentes, para exportar. */
  async statementAll(storeId: string, from: string, to: string, settlement?: Settlement, max = 5_000): Promise<StatementLine[]> {
    const rows = await this.db
      .select()
      .from(orders)
      .where(and(eq(orders.storeId, storeId), this.everPaid, this.only(settlement), gte(orders.paidAt, dayStart(from)), lt(orders.paidAt, dayAfter(to))))
      .orderBy(...timestampOrderDesc(orders.paidAt, orders.id))
      .limit(max);
    return this.lines(rows);
  }

  /** Sem escolha, o extrato traz os dois, cada linha marcada (`settlement`, `commissionSimulated`). */
  private only(settlement: Settlement | undefined) {
    return settlement ? eq(orders.settlement, settlement) : undefined;
  }

  private async lines(page: (typeof orders.$inferSelect)[]): Promise<StatementLine[]> {
    if (page.length === 0) return [];
    const carencia = await this.params.getNumber('repasse_carencia_dias');
    const result = await this.db.execute(sql`
      select t.order_id,
             coalesce(sum(case when t.kind = 'provider_fee' and e.account = 'merchant_payable' and e.direction = 'debit' then e.amount_cents else 0 end), 0)::int as provider_fee,
             coalesce(sum(case when t.kind in ('refund', 'adjustment') and e.account = 'provider_clearing' and e.direction = 'credit' then e.amount_cents else 0 end), 0)::int as refunded,
             coalesce(sum(case when e.account = 'merchant_payable' then (case when e.direction = 'credit' then 1 else -1 end) * e.amount_cents else 0 end), 0)::int as net
      from ledger_transactions t join ledger_entries e on e.transaction_id = t.id
      where t.order_id in (${sql.join(page.map((o) => sql`${o.id}::uuid`), sql`, `)})
      group by t.order_id`);
    const byOrder = new Map((result.rows as { order_id: string; provider_fee: number; refunded: number; net: number }[]).map((r) => [r.order_id, r]));
    const graceMs = carencia * 86_400_000;
    return page.map((o) => {
      const l = byOrder.get(o.id);
      const payoutStatus: PayoutStatus = o.status !== 'delivered' || !o.deliveredAt ? 'pending' : Date.now() - o.deliveredAt.getTime() < graceMs ? 'in_grace' : 'released';
      const direct = o.settlement === 'direct';
      // RN-T04: pedido do teste ainda não entregue (ou recusado/cancelado) não conta: todos os valores zerados (BUG-054).
      const counts = !direct || directSituation(o.status) === 'counted';
      return {
        orderId: o.id,
        number: o.number,
        paidAt: o.paidAt!.toISOString(),
        orderStatus: o.status,
        gross: money(counts ? o.subtotalCents - o.storeCouponCents : 0),
        commission: money(!direct ? o.commissionCents : counts ? simulatedCommissionCents(o) : 0),
        providerFee: money(l?.provider_fee ?? 0),
        refunds: money(!direct ? (l?.refunded ?? 0) : counts ? o.directRefundedCents : 0),
        net: money(!direct ? (l?.net ?? 0) : counts ? directResultCents(o) : 0),
        payoutStatus: direct ? ('direct' as const) : payoutStatus,
        settlement: o.settlement,
        commissionSimulated: direct,
        deliveryFee: money(counts ? o.deliveryFeeCents : 0),
      };
    });
  }
}

