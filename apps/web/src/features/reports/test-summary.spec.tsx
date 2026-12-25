import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { json, mockFetch, path, renderPanel } from '../../../test/render';
import { TestSummary } from './test-summary';

afterEach(() => vi.unstubAllGlobals());
const row = (over: object = {}) => ({ storeId: 's1', storeName: 'Moda Morato', orders: 5, accepted: 4, delivered: 3, refused: 1, cancelledByCustomer: 1, cancelledByStore: 0, cancelledBySystem: 0, cancelledByAdmin: 0, noShows: 1, simulatedCommission: { amount: 2697, currency: 'BRL' }, followers: 12, noticesSent: 2, repeatCustomers: 1, ...over });
const report = (data: object[], totals = row()) => ({ period: { from: '2026-12-01', to: '2026-12-25' }, data, totals });

describe('números do teste (WB-405)', () => {
  it('mostra por loja e o total, com a comissão marcada como simulada, e exporta o CSV', async () => {
    const { impl, calls } = mockFetch(
      (url) => (path(url) === 'admin/reports/test-summary.csv' ? new Response('loja\r\n', { headers: { 'content-type': 'text/csv', 'content-disposition': 'attachment; filename="teste.csv"' } }) : undefined),
      (url) => (path(url) === 'admin/reports/test-summary' ? json(report([row()])) : undefined),
    );
    vi.stubGlobal('fetch', impl);
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();
    renderPanel(<TestSummary from="2026-12-01" to="2026-12-25" />, 'finance');
    const table = await screen.findByTestId('admin.teste.table');
    expect(table).toHaveTextContent('Moda Morato');
    expect(table).toHaveTextContent('26,97');
    expect(screen.getByText('Comissão simulada, não cobrada')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('admin.teste.export'));
    await waitFor(() => expect(calls.some((c) => c.url.pathname.endsWith('test-summary.csv'))).toBe(true));
    expect(calls.find((c) => c.url.pathname.endsWith('test-summary.csv'))!.url.search).toBe('?from=2026-12-01&to=2026-12-25');
  });

  it('sem pedidos diz isso', async () => {
    vi.stubGlobal('fetch', mockFetch(() => json(report([], row({ orders: 0 })))).impl);
    renderPanel(<TestSummary from="2026-12-01" to="2026-12-25" />);
    expect(await screen.findByTestId('admin.teste.empty')).toHaveTextContent('Sem pedidos no período.');
  });
});
