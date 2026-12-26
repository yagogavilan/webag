// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from '../../app/api/proxy/[area]/[...path]/route';

/** BUG-058: o extrato em CSV passa pelo proxy sem abrir ponto em geral no caminho. */
const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const STORE = '11111111-2222-4333-8444-555555555555';
const BOM = String.fromCharCode(0xfeff);
const csv = () => new Response(`${BOM}pedido;comissao\r\n`, { status: 200, headers: { 'content-type': 'text/csv; charset=utf-8' } });

function call(method: 'GET' | 'POST', area: 'admin' | 'lojista', path: string, query = '') {
  const request = new NextRequest(`http://localhost:3001/api/proxy/${area}/${path}${query}`, { method, headers: { 'x-webag-client': 'web', cookie: `wb_${area}_at=at` } });
  return (method === 'GET' ? GET : POST)(request, { params: Promise.resolve({ area, path: path.split('/') }) });
}

describe('proxy: CSV do extrato da loja', () => {
  it('repassa a rota exata com os filtros e preserva o BOM e o tipo', async () => {
    fetchMock.mockResolvedValue(csv());
    const res = await call('GET', 'lojista', `stores/${STORE}/finance/statement.csv`, '?from=2026-12-01&to=2026-12-25&settlement=direct');
    expect(res.status).toBe(200);
    expect(String(fetchMock.mock.calls[0]![0])).toMatch(`/v1/stores/${STORE}/finance/statement.csv?from=2026-12-01&to=2026-12-25&settlement=direct`);
    expect(res.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(Array.from(new Uint8Array(await res.arrayBuffer()).slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
  });

  it.each([
    `stores/${STORE}/finance/statement.json`,
    `stores/${STORE}/finance/statement.csv.bak`,
    `stores/${STORE}/finance/statementXcsv.csv`,
    `stores/${STORE}/statement.csv`,
    `stores/nao-e-uuid/finance/statement.csv`,
    `stores/${STORE}/finance/../statement.csv`,
    `stores/../finance/statement.csv`,
    `admin/reports/orders.csv`,
  ])('recusa %s sem chamar a API', async (path) => {
    const res = await call('GET', 'lojista', path);
    expect(res.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('só leitura: POST no extrato é recusado', async () => {
    const res = await call('POST', 'lojista', `stores/${STORE}/finance/statement.csv`);
    expect(res.status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each(['reports/operations.csv', 'reports/orders.csv', 'reports/finance/revenue.csv', 'reports/finance/refunds.csv', 'reports/test-summary.csv'])('o admin continua baixando admin/%s', async (path) => {
    fetchMock.mockResolvedValue(csv());
    expect((await call('GET', 'admin', `admin/${path}`)).status).toBe(200);
  });
});
