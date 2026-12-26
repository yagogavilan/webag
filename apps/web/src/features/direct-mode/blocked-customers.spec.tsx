import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { json, mockFetch, path, renderPanel } from '../../../test/render';
import { BlockedCustomersPage } from './blocked-customers-page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => '/admin/clientes' }));
afterEach(() => vi.unstubAllGlobals());
const customer = { userId: 'u9', name: 'Diego M.', emailMasked: 'd***@exemplo.com', blockedStores: [{ storeId: 's1', storeName: 'Moda Morato', occurrences: 2 }], lastOccurrenceAt: '2026-12-24T15:00:00Z', reviewRequested: true };
const page = (data: object[]) => ({ limit: 2, nextCursor: null, data });

describe('clientes bloqueados (WB-404 C5)', () => {
  it('mostra a loja, as faltas e o pedido de revisão; desbloquear exige motivo', async () => {
    let blocked = true;
    const { impl, calls } = mockFetch(
      (url, init) => (path(url) === 'admin/users/u9/direct-orders/unblock' && init.method === 'POST' ? ((blocked = false), json({ blocked: false, blockedStores: [], limit: 2, openOrders: 0, occurrences: [] })) : undefined),
      (url) => (path(url) === 'admin/direct-orders/blocked' ? json(page(blocked ? [customer] : [])) : undefined),
    );
    vi.stubGlobal('fetch', impl);
    renderPanel(<BlockedCustomersPage />, 'operations');
    const row = await screen.findByTestId('admin.clientes.row-u9');
    expect(row).toHaveTextContent('Moda Morato (2 faltas)');
    expect(row).toHaveTextContent('Pediu revisão');
    expect(row).toHaveTextContent('E-mail: d***@exemplo.com');
    await userEvent.click(screen.getByTestId('admin.clientes.unblock-u9'));
    await userEvent.type(screen.getByTestId('admin.clientes.reason'), 'Falha da loja');
    await userEvent.click(screen.getByTestId('admin.clientes.confirm'));
    expect(await screen.findByTestId('admin.clientes.empty')).toHaveTextContent('Nenhum cliente bloqueado');
    await waitFor(() => expect(JSON.parse(String(calls.find((c) => c.init.method === 'POST')!.init.body))).toEqual({ reason: 'Falha da loja' }));
  });

  it('suporte só vê, sem o botão', async () => {
    vi.stubGlobal('fetch', mockFetch(() => json(page([customer]))).impl);
    renderPanel(<BlockedCustomersPage />, 'support');
    await screen.findByTestId('admin.clientes.row-u9');
    expect(screen.queryByTestId('admin.clientes.unblock-u9')).not.toBeInTheDocument();
    expect(screen.getByTestId('admin.clientes.read-only')).toHaveTextContent('Só Operação e Super admin desbloqueiam');
  });

  const entry = { id: 7, userId: 'u9', name: 'Diego M.', emailMasked: 'd***@exemplo.com', unblockedAt: '2026-12-25T13:00:00Z', unblockedByName: 'Caio Lima', reason: 'Falha da loja', waivedOrders: 2 };
  const history = (rows: object[]) => {
    const mock = mockFetch(
      (url) => (path(url) === 'admin/direct-orders/unblocked' ? json({ data: rows, nextCursor: null }) : undefined),
      (url) => (path(url) === 'admin/direct-orders/blocked' ? json(page([])) : undefined),
    );
    vi.stubGlobal('fetch', mock.impl);
    return mock;
  };

  it('aba Desbloqueados: desbloqueios de qualquer autor, pela rota própria e sem aviso de recorte (DEC-165)', async () => {
    const { calls } = history([entry]);
    renderPanel(<BlockedCustomersPage />, 'support');
    await userEvent.click(screen.getByTestId('admin.clientes.tab-unblocked'));
    const row = await screen.findByTestId('admin.clientes.unblocked-7');
    expect(row).toHaveTextContent('Diego M.');
    expect(row).toHaveTextContent('E-mail: d***@exemplo.com');
    expect(row).toHaveTextContent('por Caio Lima');
    expect(row).toHaveTextContent('Motivo: Falha da loja · 2 faltas deixaram de contar');
    expect(screen.getByRole('link', { name: /Ver ocorrências.*Diego M\./ })).toHaveAttribute('href', '/admin/usuarios/u9');
    expect(screen.queryByText(/só os desbloqueios feitos por você/)).not.toBeInTheDocument();
    expect(calls.some((c) => path(c.url) === 'admin/audit-log' || path(c.url).startsWith('admin/users/'))).toBe(false);
  });

  it('aba Desbloqueados vazia', async () => {
    history([]);
    renderPanel(<BlockedCustomersPage />, 'operations');
    await userEvent.click(screen.getByTestId('admin.clientes.tab-unblocked'));
    expect(await screen.findByTestId('admin.clientes.unblocked-empty')).toHaveTextContent('Nenhum desbloqueio ainda');
  });

  it('o campo do motivo pede para não escrever dados pessoais', async () => {
    vi.stubGlobal('fetch', mockFetch(() => json(page([customer]))).impl);
    renderPanel(<BlockedCustomersPage />, 'operations');
    await userEvent.click(await screen.findByTestId('admin.clientes.unblock-u9'));
    expect(screen.getByTestId('admin.clientes.reason')).toHaveAccessibleDescription(/Não escreva dados pessoais\./);
  });
});
