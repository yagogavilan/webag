import { describe, expect, it } from 'vitest';
import { directResultCents, orderCommissionPct, simulatedCommissionCents } from './direct.js';

const order = { status: 'delivered', totalCents: 10_500, commissionCents: 1_000, commissionReturnedCents: 0, directRefundedCents: 0 };

describe('resultado simulado do pedido direto (DEC-161 B2)', () => {
  it('sem devolução: total menos a comissão', () => {
    expect(directResultCents(order)).toBe(9_500);
  });

  it('devolução total: zero, nunca mais que antes (R$ 95 virava R$ 105)', () => {
    expect(directResultCents({ ...order, commissionReturnedCents: 1_000, directRefundedCents: 10_500 })).toBe(0);
  });

  it('devolução parcial: sai o devolvido e volta só a comissão dele', () => {
    expect(directResultCents({ ...order, commissionReturnedCents: 250, directRefundedCents: 2_500 })).toBe(7_250);
  });

  it.each(['cancelled', 'refused'])('pedido %s não conta', (status) => {
    expect(directResultCents({ ...order, status })).toBe(0);
    expect(simulatedCommissionCents({ ...order, status })).toBe(0);
  });
});

describe('percentual de comissão do pedido', () => {
  it('uma taxa só: a própria; duas taxas: a efetiva; sem base: zero', () => {
    expect(orderCommissionPct([1_500, 1_500], 1_500, 10_000)).toBe(15);
    expect(orderCommissionPct([1_000, 1_500], 1_250, 10_000)).toBe(12.5);
    expect(orderCommissionPct([], 0, 0)).toBe(0);
  });
});
