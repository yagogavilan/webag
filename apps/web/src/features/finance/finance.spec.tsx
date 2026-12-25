import { screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { financeApi, periodOf } from '@/lib/api/finance';
import { canSeeSalesValues } from '@/lib/lojista-access';
import { json, mockFetch } from '../../../test/render';
import { fakeStore, renderLojista, storeHandlers } from '../../../test/lojista';
import { FinancePage } from './finance-page';
import { chartSummary, dayLabel } from './sales-chart';
import userEvent from '@testing-library/user-event';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => '/lojista/financeiro' }));

const money = (amount: number) => ({ amount, currency: 'BRL' as const });
afterEach(() => vi.unstubAllGlobals());

describe('financeiro do lojista', () => {
  it('períodos em dias de Brasília, inclusivos', () => {
    const now = new Date('2026-11-19T15:00:00Z');
    expect(periodOf('today', now)).toEqual({ from: '2026-11-19', to: '2026-11-19' });
    expect(periodOf('7d', now)).toEqual({ from: '2026-11-13', to: '2026-11-19' });
    expect(periodOf('month', now)).toEqual({ from: '2026-11-01', to: '2026-11-19' });
  });

  it('valores de venda só para o dono ou com a permissão `sales_values`', () => {
    expect(canSeeSalesValues(fakeStore({ role: 'owner' }))).toBe(true);
    expect(canSeeSalesValues(fakeStore({ role: 'staff', permissions: ['orders'] }))).toBe(false);
    expect(canSeeSalesValues(fakeStore({ role: 'staff', permissions: ['orders', 'sales_values'] }))).toBe(true);
  });

  it('o resumo mostra vendas, comissão e líquido; o funcionário vê "sem acesso"', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch(
        (url) =>
          url.pathname.endsWith('/finance/summary')
            ? json({ period: { from: '2026-10-21', to: '2026-11-19' }, sales: { period: {}, orders: 12, gross: money(124000), averageTicket: money(10333) }, commission: { charged: money(18600), returned: money(0), net: money(18600) }, providerFees: money(4900), refunds: money(0), net: money(100500), receivable: { informational: true, graceDays: 7, pending: { orders: 1, amount: money(9000) }, inGrace: { orders: 2, amount: money(20000) }, released: { orders: 9, amount: money(71500) } } })
            : undefined,
        ...storeHandlers(fakeStore({ id: 's1', status: 'live', step: 4, name: 'Casa Bela' })),
      ).impl,
    );
    renderLojista(<FinancePage />);
    expect(await screen.findByTestId('lojista.financeiro.kpi-net')).toHaveTextContent('1.005,00');
    expect(screen.getByTestId('lojista.financeiro.kpi-commission')).toHaveTextContent('186,00');
  });

  it('funcionário não vê o financeiro', async () => {
    vi.stubGlobal('fetch', mockFetch(...storeHandlers(fakeStore({ id: 's1', status: 'live', step: 4, role: 'staff', name: 'Casa Bela' }))).impl);
    renderLojista(<FinancePage />);
    expect(await screen.findByText(/não tem acesso|sem acesso/i)).toBeInTheDocument();
  });
});

describe('gráfico de vendas por dia (WB-198)', () => {
  const summary = { period: { from: '2026-10-21', to: '2026-11-19' }, sales: { period: {}, orders: 3, gross: money(30000), averageTicket: money(10000) }, commission: { charged: money(3000), returned: money(0), net: money(3000) }, providerFees: money(0), refunds: money(0), net: money(27000), receivable: { informational: true, graceDays: 7, pending: { orders: 0, amount: money(0) }, inGrace: { orders: 0, amount: money(0) }, released: { orders: 3, amount: money(27000) } } };
  const daily = { period: { from: '2026-11-17', to: '2026-11-19' }, timezone: 'America/Sao_Paulo', data: [{ date: '2026-11-17', orders: 2, gross: money(20000) }, { date: '2026-11-18', orders: 0, gross: money(0) }, { date: '2026-11-19', orders: 1, gross: money(10000) }] };

  it('resumo em texto: total, melhor dia e dias sem venda', () => {
    expect(dayLabel('2026-11-19')).toBe('19/11');
    expect(chartSummary(daily.data as never).replace(/\u00a0/g, ' ')).toBe('3 pedidos, R$ 300,00 no período. Melhor dia: 17/11, R$ 200,00. 1 dia sem venda.');
    expect(chartSummary([{ date: '2026-11-17', orders: 0, gross: money(0) }] as never)).toBe('Nenhuma venda no período.');
  });

  it('mostra o gráfico e a tabela equivalente', async () => {
    vi.stubGlobal('fetch', mockFetch((url) => (url.pathname.endsWith('/finance/sales/daily') ? json(daily) : url.pathname.endsWith('/finance/summary') ? json(summary) : undefined), ...storeHandlers(fakeStore({ id: 's1', status: 'live', step: 4, name: 'Casa Bela' }))).impl);
    renderLojista(<FinancePage />);
    expect(await screen.findByTestId('lojista.financeiro.chart')).toBeInTheDocument();
    expect(await screen.findByRole('img', { name: /Gráfico de vendas por dia.*Melhor dia: 17\/11/ })).toBeInTheDocument();
    expect(screen.getByTestId('lojista.financeiro.bar-2026-11-18')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('lojista.financeiro.chart-toggle'));
    const table = screen.getByTestId('lojista.financeiro.chart-table');
    expect(table).toHaveTextContent('17/11');
    expect(table).toHaveTextContent('R$ 200,00');
  });

  it('falha só o gráfico: o resto do resumo continua e há ação de tentar de novo', async () => {
    vi.stubGlobal('fetch', mockFetch((url) => (url.pathname.endsWith('/finance/sales/daily') ? json({ code: 'X', title: 'x', status: 500 }, 500) : url.pathname.endsWith('/finance/summary') ? json(summary) : undefined), ...storeHandlers(fakeStore({ id: 's1', status: 'live', step: 4, name: 'Casa Bela' }))).impl);
    renderLojista(<FinancePage />);
    expect(await screen.findByTestId('lojista.financeiro.chart-error')).toBeInTheDocument();
    expect(screen.getByTestId('lojista.financeiro.kpi-net')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeInTheDocument();
  });
});

describe('vendas do teste separadas das reais (DEC-161/163)', () => {
  const sales = (orders: number, gross: number) => ({ period: {}, orders, gross: money(gross), averageTicket: money(orders ? Math.round(gross / orders) : 0) });
  const simulated = { orders: 2, gross: money(20000), deliveryFee: money(1000), commission: money(1500), refunds: money(5000), result: money(14500) };
  const summaryOf = (realOrders: number) => ({
    period: { from: '2026-11-26', to: '2026-12-25' },
    sales: sales(realOrders, realOrders * 10000),
    commission: { charged: money(realOrders * 1000), returned: money(0), net: money(realOrders * 1000) },
    providerFees: money(0),
    refunds: money(0),
    net: money(realOrders * 9000),
    receivable: { informational: true, graceDays: 7 },
    simulated,
  });
  const line = (settlement: 'direct' | 'in_app') => ({
    orderId: `o-${settlement}`, number: settlement === 'direct' ? 'WB-TESTE' : 'WB-REAL', paidAt: '2026-12-20T12:00:00Z', orderStatus: 'delivered', gross: money(10000), commission: money(1000), providerFee: money(0),
    refunds: money(0), net: money(9000), payoutStatus: settlement === 'direct' ? 'direct' : 'released', settlement, commissionSimulated: settlement === 'direct', deliveryFee: money(0),
  });
  const owner = (over: Parameters<typeof fakeStore>[0] = {}) => fakeStore({ id: 's1', status: 'live', step: 4, name: 'Casa Bela', ...over });
  const serve = (summary: unknown, store = owner(), rows?: object[]) => {
    const mock = mockFetch(
      (url) => {
        if (url.pathname.endsWith('/finance/summary')) return json(summary);
        if (url.pathname.endsWith('/finance/statement')) return json({ data: rows ?? [line(url.searchParams.get('settlement') === 'direct' ? 'direct' : 'in_app')], nextCursor: null });
        return undefined;
      },
      ...storeHandlers(store),
    );
    vi.stubGlobal('fetch', mock.impl);
    return mock;
  };
  const asked = (mock: ReturnType<typeof mockFetch>, path: string) => mock.calls.filter((c) => c.url.pathname.endsWith(path)).map((c) => c.url.searchParams.get('settlement'));

  it('depois da virada: quadro de vendas reais e quadro de vendas do teste, sem somar', async () => {
    const mock = serve(summaryOf(3));
    renderLojista(<FinancePage />);
    expect(await screen.findByTestId('lojista.financeiro.kpi-gross')).toHaveTextContent('300,00');
    expect(screen.getByTestId('lojista.financeiro.real')).toHaveTextContent('Vendas reais');
    expect(screen.getByRole('heading', { name: 'Vendas do teste' })).toBeInTheDocument();
    expect(screen.getByTestId('lojista.financeiro.kpi-result')).toHaveTextContent('145,00');
    expect(screen.getByTestId('lojista.financeiro.sim-refunds')).toHaveTextContent('50,00');
    expect(screen.getByTestId('lojista.financeiro.kpi-net')).toHaveTextContent('270,00');
    expect(asked(mock, '/finance/summary')).toEqual(['in_app']);
    expect(asked(mock, '/finance/sales/daily')).toEqual(['in_app']);
  });

  it('sem venda real ainda, o teste antigo continua visível ao lado do aviso', async () => {
    serve(summaryOf(0));
    renderLojista(<FinancePage />);
    expect(await screen.findByTestId('lojista.financeiro.real-empty')).toHaveTextContent('Ainda sem vendas reais');
    expect(screen.getByTestId('lojista.financeiro.kpi-result')).toHaveTextContent('145,00');
    expect(screen.queryByTestId('lojista.financeiro.empty')).not.toBeInTheDocument();
  });

  it('loja no teste com vendas reais anteriores mostra as duas contas', async () => {
    serve(summaryOf(1), owner({ direct: true }));
    renderLojista(<FinancePage />);
    expect(await screen.findByTestId('lojista.financeiro.kpi-result')).toHaveTextContent('145,00');
    expect(screen.getByTestId('lojista.financeiro.kpi-gross')).toHaveTextContent('100,00');
  });

  it('extrato: uma lista por tipo de venda, começando pelo modo atual', async () => {
    const mock = serve(summaryOf(1));
    renderLojista(<FinancePage />);
    await userEvent.click(await screen.findByTestId('lojista.financeiro.tab-statement'));
    expect(await screen.findByText('WB-REAL')).toBeInTheDocument();
    expect(screen.getByTestId('lojista.financeiro.statement-in_app')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('WB-TESTE')).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId('lojista.financeiro.statement-direct'));
    expect(await screen.findByText('WB-TESTE')).toBeInTheDocument();
    expect(screen.queryByText('WB-REAL')).not.toBeInTheDocument();
    expect(asked(mock, '/finance/statement')).toEqual(['in_app', 'direct']);
  });

  it('extrato da loja no teste começa nas vendas do teste e exporta só elas', async () => {
    serve(summaryOf(0), owner({ direct: true }));
    renderLojista(<FinancePage />);
    await userEvent.click(await screen.findByTestId('lojista.financeiro.tab-statement'));
    expect(await screen.findByText('WB-TESTE')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Vendas do teste' })).toHaveAttribute('aria-pressed', 'true');
    expect(financeApi.csvUrl('s1', { from: '2026-12-01', to: '2026-12-25' }, 'direct')).toContain('statement.csv?from=2026-12-01&to=2026-12-25&settlement=direct');
  });

  it('extrato do teste: aberto diz "Ainda não conta", recusado e cancelado "Não conta", com os quatro campos zerados (DEC-169)', async () => {
    const row = (orderStatus: string) => ({ ...line('direct'), orderId: `o-${orderStatus}`, number: `WB-${orderStatus}`, orderStatus, gross: money(0), commission: money(0), net: money(0) });
    serve(summaryOf(0), owner({ direct: true }), [row('received'), row('refused'), row('cancelled'), line('direct')]);
    renderLojista(<FinancePage />);
    await userEvent.click(await screen.findByTestId('lojista.financeiro.tab-statement'));
    const open = await screen.findByTestId('lojista.financeiro.payment-o-received');
    expect(open).toHaveTextContent('Ainda não conta');
    expect(open).toHaveTextContent('Passa a contar quando o pedido for entregue.');
    expect(open.textContent?.replace(/\u00a0/g, ' ')).toContain('Vendas R$ 0,00 · Entrega R$ 0,00 · Devolvido R$ 0,00 · Comissão R$ 0,00 (simulada)');
    expect(open).not.toHaveTextContent('Simulado');
    for (const status of ['refused', 'cancelled']) {
      const closed = screen.getByTestId(`lojista.financeiro.payment-o-${status}`);
      expect(closed).toHaveTextContent('Não conta');
      expect(closed).toHaveTextContent('Pedido recusado ou cancelado.');
      expect(closed).not.toHaveTextContent('Ainda não conta');
    }
    const delivered = screen.getByTestId('lojista.financeiro.payment-o-direct');
    expect(delivered).toHaveTextContent('Simulado');
    expect(delivered).not.toHaveTextContent('não conta');
  });
});
