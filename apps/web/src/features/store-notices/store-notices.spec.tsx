import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { json, mockFetch, path, renderPanel } from '../../../test/render';
import { changeRows, limitErrors } from './common';
import { StoreNoticesAdminPage } from './notices-admin-page';
import { StoreNoticesStorePage } from './notices-store-page';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => '/admin/notificacoes' }));
afterEach(() => vi.unstubAllGlobals());

const item = (over: Record<string, unknown> = {}) => ({ storeId: 's1', storeName: 'Moda Morato', storeStatus: 'approved', enabled: true, perDay: 1, perWeek: 2, perMonth: 8, usage: { day: 1, week: 1, month: 1 }, state: 'limit_reached', followers: 38, updatedAt: '2026-12-25T10:00:00Z', ...over });
const detail = (over: Record<string, unknown> = {}) => ({ ...item(over), clientCaps: { perDay: 3, perWeek: 10 }, sends: [{ id: 'n1', createdAt: '2026-12-25T13:00:00Z', authorName: 'Marcos', text: 'Coleção nova', status: 'sent', recipients: 37, removedAt: null, removedBy: null }], changes: [] });
const defaults = { perDay: 1, perWeek: 2, perMonth: 8, enabled: false, clientCaps: { perDay: 3, perWeek: 10 }, changes: [] };
const list = { data: [item()], nextCursor: null, totalStores: 1, enabledStores: 1 };
const bodyOf = (calls: { init: RequestInit }[], method: string) => JSON.parse(String(calls.find((c) => c.init.method === method)!.init.body)) as unknown;

describe('limites de avisos (WB-419 C3 e C6)', () => {
  it('aponta o campo: não inteiro, negativo e ordem dia <= semana <= mês', () => {
    expect(limitErrors({ perDay: '-1', perWeek: '2', perMonth: '1,5' })).toEqual({ perDay: 'Use um número inteiro de 0 a 999.', perMonth: 'Use um número inteiro de 0 a 999.' });
    expect(limitErrors({ perDay: '3', perWeek: '2', perMonth: '8' })).toEqual({ perDay: 'O limite por dia não pode ser maior que o da semana.' });
    expect(limitErrors({ perDay: '1', perWeek: '9', perMonth: '8' })).toEqual({ perWeek: 'O limite por semana não pode ser maior que o do mês.' });
    expect(limitErrors({ perDay: '0', perWeek: '0', perMonth: '0' })).toEqual({});
  });

  it('cada campo alterado vira uma linha do histórico', () => {
    const rows = changeRows([{ at: '2026-12-25T10:00:00Z', actorName: 'Ana', action: 'store_notice_limits.update', before: { enabled: false, perDay: 1 }, after: { enabled: true, perDay: 2 }, reason: null }]);
    expect(rows.map((r) => [r.what, r.before, r.after])).toEqual([['Envio', 'Desligado', 'Ligado'], ['Por dia', '1', '2']]);
  });
});

describe('Notificações das lojas (admin)', () => {
  it('lista uso, inscritos e situação; desligar pede confirmação', async () => {
    const { impl, calls } = mockFetch(
      (url, init) => (path(url) === 'admin/store-notices/stores/s1' && init.method === 'PATCH' ? json(detail({ enabled: false })) : undefined),
      (url) => (path(url) === 'admin/store-notices/stores' ? json(list) : undefined),
    );
    vi.stubGlobal('fetch', impl);
    renderPanel(<StoreNoticesAdminPage />);
    const row = await screen.findByTestId('admin.notificacoes.row-s1');
    expect(row).toHaveTextContent('Limite atingido');
    expect(row).toHaveTextContent('1 de 1 usados');
    expect(row).toHaveTextContent('38');
    expect(screen.getByTestId('admin.notificacoes.enabled-count')).toHaveTextContent('1 de 1 loja com envio ligado.');
    await userEvent.click(screen.getByTestId('admin.notificacoes.row-s1-switch'));
    expect(screen.getByTestId('admin.notificacoes.off-dialog')).toHaveTextContent('ainda publica na própria página');
    expect(calls.some((c) => c.init.method === 'PATCH')).toBe(false);
    await userEvent.click(screen.getByTestId('admin.notificacoes.off-confirm'));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PATCH')).toBe(true));
    expect(bodyOf(calls, 'PATCH')).toEqual({ enabled: false });
  });

  it('Operação só vê: chave desabilitada e aviso de leitura', async () => {
    vi.stubGlobal('fetch', mockFetch((url) => (path(url) === 'admin/store-notices/stores' ? json(list) : undefined)).impl);
    renderPanel(<StoreNoticesAdminPage />, 'operations');
    expect(await screen.findByTestId('admin.notificacoes.row-s1-switch')).toBeDisabled();
    expect(screen.getByTestId('admin.notificacoes.read-only')).toHaveTextContent('Só o super admin');
  });

  it('Financeiro não tem acesso', () => {
    renderPanel(<StoreNoticesAdminPage />, 'finance');
    expect(screen.getByTestId('no-access')).toBeInTheDocument();
  });

  it('padrão: diz que loja nova nasce desligada e salva os três limites', async () => {
    const { impl, calls } = mockFetch(
      (url, init) => (path(url) === 'admin/store-notices/defaults' ? json(init.method === 'PUT' ? { ...defaults, perDay: 2 } : defaults) : undefined),
      (url) => (path(url) === 'admin/store-notices/stores' ? json(list) : undefined),
    );
    vi.stubGlobal('fetch', impl);
    renderPanel(<StoreNoticesAdminPage />);
    await userEvent.click(screen.getByTestId('admin.notificacoes.tab-defaults'));
    expect(await screen.findByTestId('admin.notificacoes.default-enabled')).toHaveTextContent('Envio: desligado');
    const day = screen.getByTestId('admin.notificacoes.default-perDay');
    await userEvent.clear(day);
    await userEvent.type(day, '2');
    await userEvent.click(screen.getByTestId('admin.notificacoes.default-save'));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PUT')).toBe(true));
    expect(bodyOf(calls, 'PUT')).toEqual({ perDay: 2, perWeek: 2, perMonth: 8 });
  });

  it('detalhe: avisa quando o limite novo fica abaixo do usado e remove um aviso (Operação sem desligar o envio)', async () => {
    const { impl, calls } = mockFetch(
      (url, init) => (path(url) === 'admin/content-reports/store_notice/n1/remove' && init.method === 'POST' ? json({ status: 'removed', reports: 0 }) : undefined),
      (url) => (path(url) === 'admin/store-notices/stores/s1' ? json({ ...detail(), usage: { day: 1, week: 1, month: 1 }, perDay: 2 }) : undefined),
      (url) => (path(url) === 'admin/store-notices/defaults' ? json(defaults) : undefined),
    );
    vi.stubGlobal('fetch', impl);
    const view = renderPanel(<StoreNoticesStorePage id="s1" />);
    const day = await screen.findByTestId('admin.notificacoes.limit-perDay');
    await userEvent.clear(day);
    await userEvent.type(day, '1');
    expect(screen.getByTestId('admin.notificacoes.limit-warning')).toHaveTextContent('A loja já usou 1 hoje.');
    view.unmount();

    renderPanel(<StoreNoticesStorePage id="s1" />, 'operations');
    const send = await screen.findByTestId('admin.notificacoes.send-n1');
    expect(send).toHaveTextContent('Recebida por 37');
    expect(screen.queryByTestId('admin.notificacoes.limit-save')).not.toBeInTheDocument();
    await userEvent.click(within(send).getByTestId('admin.notificacoes.send-n1-remove'));
    expect(screen.queryByTestId('admin.notificacoes.remove-disable')).not.toBeInTheDocument();
    await userEvent.click(screen.getByTestId('admin.notificacoes.remove-reason-spam'));
    await userEvent.click(screen.getByTestId('admin.notificacoes.remove-confirm'));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'POST')).toBe(true));
    expect(bodyOf(calls, 'POST')).toEqual({ reasonCode: 'spam' });
  });
});
