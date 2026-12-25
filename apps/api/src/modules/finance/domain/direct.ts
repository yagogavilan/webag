/**
 * ADR-021 / RN-T04: contas do pedido SEM pagamento no app (dinheiro simulado, nunca no ledger). Uma regra só para o resumo, o extrato, o
 * detalhe do pedido e o CSV (DEC-161 B2: a devolução concluída reduz o resultado da loja, nunca aumenta).
 */
export interface DirectOrderMoney {
  status: string;
  totalCents: number;
  commissionCents: number;
  commissionReturnedCents: number;
  directRefundedCents: number;
}

/** Pedido cancelado ou recusado não aconteceu. */
export const isDeadDirectOrder = (status: string): boolean => status === 'cancelled' || status === 'refused';

export const simulatedCommissionCents = (o: Omit<DirectOrderMoney, 'totalCents' | 'directRefundedCents'>): number => (isDeadDirectOrder(o.status) ? 0 : o.commissionCents - o.commissionReturnedCents);

/** Resultado da loja = total - devolvido - comissão que sobrou. */
export const directResultCents = (o: DirectOrderMoney): number => (isDeadDirectOrder(o.status) ? 0 : o.totalCents - o.directRefundedCents - simulatedCommissionCents(o));

/**
 * Percentual de comissão do pedido para a tela: o dos itens quando é um só; com categorias de taxas diferentes, o efetivo sobre a base
 * (produtos menos o cupom da loja). Duas casas.
 */
export function orderCommissionPct(ratesBp: readonly number[], commissionCents: number, baseCents: number): number {
  const distinct = new Set(ratesBp);
  if (distinct.size === 1) return [...distinct][0]! / 100;
  return baseCents > 0 ? Math.round((commissionCents * 10_000) / baseCents) / 100 : 0;
}
