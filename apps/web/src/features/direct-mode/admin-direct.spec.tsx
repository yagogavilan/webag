import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CommissionReportPage, commissionCsv } from '@/features/admin-finance/commission-report-page';
import { AppVersionPage, compareVersions, releaseErrors } from '@/features/app-version/app-version-page';
import { FlagsPage } from '@/features/flags/flags-page';
import { reorderChanges } from '@/features/marketing/banners-page';
import { StoreLocationCard } from '@/features/stores/store-location';
import { TestGuestsPage, guestErrors } from '@/features/test-guests/test-guests-page';
import type { AdminStoreDetail } from '@/lib/api/admin-stores';
import { parseCoordinate, splitPair } from '@/lib/geo';
import { json, mockFetch, path, renderPanel } from '../../../test/render';
import { DirectStanding } from './direct-standing';
import { PaymentModeCard } from './payment-mode-card';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => '/admin' }));
afterEach(() => vi.unstubAllGlobals());

const money = (amount: number) => ({ amount, currency: 'BRL' as const });
const mode = { inApp: false, flagEnabled: true, confirmationRequired: false, provider: 'none', providerConfigured: false, storesWithoutPaymentAccount: 2, openDirectOrders: 3 };
const body = (calls: { init: RequestInit }[], method: string) => JSON.parse(String(calls.find((c) => c.init.method === method)!.init.body)) as unknown;

describe('modo de pagamento (WB-401)', () => {
  it('diz que nada é cobrado e o que mudaria ao ligar', async () => {
    vi.stubGlobal('fetch', mockFetch((url) => (path(url) === 'admin/payment-mode' ? json(mode) : undefined)).impl);
    renderPanel(<PaymentModeCard />, 'support');
    const card = await screen.findByTestId('admin.modo-pagamento.card');
    expect(card).toHaveTextContent('Modo de teste: sem pagamento no app. Nada é cobrado');
    expect(card).toHaveTextContent('nenhum configurado no servidor');
    expect(card).toHaveTextContent('3 pedidos de teste em aberto');
  });

  it('sem provedor, a flag de pagamento fica só para leitura; o teste fechado pede motivo', async () => {
    const { impl, calls } = mockFetch(
      (url) => (path(url) === 'admin/payment-mode' ? json(mode) : undefined),
      (url, init) => (path(url) === 'admin/feature-flags/teste_fechado' && init.method === 'PUT' ? json({ key: 'teste_fechado', enabled: false, description: 'x', updatedAt: null }) : undefined),
      (url) => (path(url) === 'admin/feature-flags' ? json({ data: [{ key: 'pagamento_no_app', enabled: false, description: 'x', updatedAt: null }, { key: 'teste_fechado', enabled: true, description: 'x', updatedAt: null }], nextCursor: null }) : undefined),
    );
    vi.stubGlobal('fetch', impl);
    renderPanel(<FlagsPage />);
    expect(await screen.findByTestId('admin.flags.flag-pagamento_no_app-locked')).toHaveTextContent('Somente leitura');
    expect(screen.getByTestId('admin.flags.flag-pagamento_no_app-switch')).toBeDisabled();
    await userEvent.click(screen.getByTestId('admin.flags.flag-teste_fechado-switch'));
    await userEvent.type(screen.getByTestId('admin.flags.reason'), 'Abrindo para o público');
    await userEvent.click(screen.getByTestId('admin.flags.confirm'));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PUT')).toBe(true));
    expect(body(calls, 'PUT')).toEqual({ enabled: false, reason: 'Abrindo para o público' });
  });
});

const storeDetail = (lat: number | null) => ({ store: { id: 's1', status: 'in_review', address: { cep: '07900000', street: 'Rua A', number: '1', complement: null, neighborhood: 'Centro', city: 'Francisco Morato', state: 'SP', lat, lng: lat === null ? null : -46.74 } } }) as unknown as AdminStoreDetail;

describe('localização da loja (WB-421 C2, DEC-157)', () => {
  it('lê vírgula ou ponto e separa o par colado sem confundir com a vírgula decimal', () => {
    expect(parseCoordinate('-23,2817', 90)).toBe(-23.2817);
    expect(parseCoordinate('abc', 90)).toBeNull();
    expect(parseCoordinate('-91', 90)).toBeNull();
    expect(splitPair('-23.2817, -46.7442')).toEqual(['-23.2817', '-46.7442']);
    expect(splitPair('-23,2817')).toBeNull();
  });

  it('cola os dois números, confere no mapa e salva com motivo', async () => {
    const { impl, calls } = mockFetch((url, init) => (path(url) === 'admin/stores/s1/location' && init.method === 'PUT' ? json({ storeId: 's1', lat: -23.2817, lng: -46.7442 }) : undefined));
    vi.stubGlobal('fetch', impl);
    renderPanel(<StoreLocationCard detail={storeDetail(null)} />, 'operations');
    expect(screen.getByTestId('admin.local-loja.state')).toHaveTextContent('Sem localização');
    await userEvent.click(screen.getByTestId('admin.local-loja.save'));
    expect(screen.getByText('Escreva o motivo.')).toBeInTheDocument();
    expect(calls).toHaveLength(0);
    await userEvent.click(screen.getByTestId('admin.local-loja.lat'));
    await userEvent.paste('-23.2817, -46.7442');
    expect(screen.getByTestId('admin.local-loja.lng')).toHaveValue('-46.7442');
    expect(screen.getByTestId('admin.local-loja.map-link')).toHaveAttribute('href', expect.stringContaining('openstreetmap.org/?mlat=-23.2817&mlon=-46.7442'));
    await userEvent.type(screen.getByTestId('admin.local-loja.reason'), 'Conferido no mapa');
    await userEvent.click(screen.getByTestId('admin.local-loja.save'));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PUT')).toBe(true));
    expect(body(calls, 'PUT')).toEqual({ lat: -23.2817, lng: -46.7442, reason: 'Conferido no mapa' });
  });

  it('ponto fora da região mostra o motivo; suporte só consulta', async () => {
    vi.stubGlobal('fetch', mockFetch(() => json({ code: 'POINT_OUT_OF_REGION', title: 'x', status: 422 }, 422)).impl);
    const first = renderPanel(<StoreLocationCard detail={storeDetail(-1)} />);
    await userEvent.type(screen.getByTestId('admin.local-loja.reason'), 'Correção');
    await userEvent.click(screen.getByTestId('admin.local-loja.save'));
    expect(await screen.findByTestId('admin.local-loja.error')).toHaveTextContent('fora da região atendida');
    first.unmount();
    renderPanel(<StoreLocationCard detail={storeDetail(null)} />, 'support');
    expect(screen.getByTestId('admin.local-loja.lat')).toBeDisabled();
    expect(screen.queryByTestId('admin.local-loja.save')).not.toBeInTheDocument();
  });
});

const standing = { blocked: true, blockedStores: [{ storeId: 's1', storeName: 'Moda Morato' }], limit: 2, openOrders: 0, occurrences: [{ orderId: 'o1', number: 'WB-AAAAA', storeId: 's1', storeName: 'Moda Morato', reason: 'nobody_home', at: '2026-12-20T12:00:00Z', waivedAt: null, reviewRequestedAt: '2026-12-21T12:00:00Z', reviewNote: 'Eu estava em casa' }] };

describe('cliente bloqueado (WB-404, DEC-156, SEC-235)', () => {
  it('suporte vê o bloqueio e o pedido de revisão, sem desbloquear', async () => {
    vi.stubGlobal('fetch', mockFetch(() => json(standing)).impl);
    renderPanel(<DirectStanding userId="u9" name="Diego M." />, 'support');
    expect(await screen.findByTestId('admin.bloqueio-teste.state')).toHaveTextContent('Bloqueado');
    expect(screen.getByTestId('admin.bloqueio-teste.review-o1')).toHaveTextContent('Eu estava em casa');
    expect(screen.queryByTestId('admin.bloqueio-teste.unblock')).not.toBeInTheDocument();
    expect(screen.getByTestId('admin.bloqueio-teste.read-only')).toBeInTheDocument();
  });

  it('operação desbloqueia com motivo', async () => {
    const { impl, calls } = mockFetch(
      (url, init) => (init.method === 'POST' ? json({ ...standing, blocked: false, blockedStores: [], occurrences: [] }) : undefined),
      () => json(standing),
    );
    vi.stubGlobal('fetch', impl);
    renderPanel(<DirectStanding userId="u9" name="Diego M." />, 'operations');
    await userEvent.click(await screen.findByTestId('admin.bloqueio-teste.unblock'));
    await userEvent.type(screen.getByTestId('admin.bloqueio-teste.reason'), 'Falha da loja');
    await userEvent.click(screen.getByTestId('admin.bloqueio-teste.confirm'));
    expect(await screen.findByText('Cliente desbloqueado. Registrado na auditoria.')).toBeInTheDocument();
    expect(path(calls.find((c) => c.init.method === 'POST')!.url)).toBe('admin/users/u9/direct-orders/unblock');
    expect(body(calls, 'POST')).toEqual({ reason: 'Falha da loja' });
    expect(screen.getByTestId('admin.bloqueio-teste.state')).toHaveTextContent('Pode pedir');
  });
});

describe('convidados do teste (SEC-234)', () => {
  it('exige e-mail válido (SEC-241); o celular é opcional', () => {
    expect(guestErrors('', '11999998888')).toEqual({ email: 'Informe o e-mail da pessoa.' });
    expect(guestErrors('x@', '123')).toEqual({ email: 'Confira o e-mail.', phone: 'Confira o celular com DDD.' });
    expect(guestErrors('a@exemplo.com', '')).toEqual({});
  });

  it('adiciona mandando só os campos preenchidos, com o celular só em dígitos', async () => {
    const { impl, calls } = mockFetch(
      (url, init) => (path(url) === 'admin/test-guests' && init.method === 'POST' ? json({ id: 'g1' }, 201) : undefined),
      (url) => (path(url) === 'admin/test-guests' ? json({ data: [], nextCursor: null }) : undefined),
    );
    vi.stubGlobal('fetch', impl);
    renderPanel(<TestGuestsPage />, 'operations');
    expect(await screen.findByTestId('admin.convidados.empty')).toBeInTheDocument();
    await userEvent.type(screen.getByTestId('admin.convidados.email'), 'amigo@exemplo.com');
    await userEvent.type(screen.getByTestId('admin.convidados.phone'), '11999998888');
    await userEvent.click(screen.getByTestId('admin.convidados.add'));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'POST')).toBe(true));
    expect(body(calls, 'POST')).toEqual({ email: 'amigo@exemplo.com', phone: '11999998888' });
  });

  it('selo diz se o e-mail foi confirmado (DEC-166)', async () => {
    const guest = (id: string, claimedAt: string | null) => ({ id, name: id, email: `${id}@exemplo.com`, phone: null, claimedByUserId: claimedAt ? 'u1' : null, claimedAt, createdAt: '2026-12-20T12:00:00Z' });
    vi.stubGlobal('fetch', mockFetch((url) => (path(url) === 'admin/test-guests' ? json({ data: [guest('g1', '2026-12-24T12:00:00Z'), guest('g2', null)], nextCursor: null }) : undefined)).impl);
    renderPanel(<TestGuestsPage />, 'operations');
    expect(await screen.findByTestId('admin.convidados.row-g1')).toHaveTextContent('E-mail confirmado');
    expect(screen.getByTestId('admin.convidados.row-g2')).toHaveTextContent('Ainda não confirmou');
    expect(screen.queryByText(/Já criou a conta|Ainda não usou/)).not.toBeInTheDocument();
  });

  it('financeiro não tem a tela', () => {
    vi.stubGlobal('fetch', mockFetch().impl);
    renderPanel(<TestGuestsPage />, 'finance');
    expect(screen.getByTestId('no-access')).toBeInTheDocument();
  });
});

const totals = (orders: number, commission: number) => ({ orders, sales: money(commission * 10), commission: money(commission) });
const report = { period: { from: '2026-11-26', to: '2026-12-25' }, data: [{ storeId: 's1', storeName: '=HYPERLINK("x")', simulated: totals(2, 3000), real: totals(0, 0) }], totals: { simulated: totals(2, 3000), real: totals(0, 0) } };

describe('financeiro do admin (WB-417 C3/C5)', () => {
  it('mostra simulada e real separadas, sem somar', async () => {
    vi.stubGlobal('fetch', mockFetch(() => json(report)).impl);
    renderPanel(<CommissionReportPage />, 'finance');
    expect(await screen.findByTestId('admin.financeiro-admin.kpi-simulated')).toHaveTextContent('30,00');
    expect(screen.getByTestId('admin.financeiro-admin.kpi-simulated')).toHaveTextContent('Simulada, não cobrada');
    expect(screen.getByTestId('admin.financeiro-admin.kpi-real')).toHaveTextContent('0,00');
  });

  it('cada linha do CSV diz o tipo e o nome da loja não vira fórmula', () => {
    const csv = commissionCsv(report);
    expect(csv).toContain(`"'=HYPERLINK(""x"")";simulada;2;300,00;30,00`);
    expect(csv).not.toContain(';real;');
  });
});

describe('versão do app (WB-406 C5)', () => {
  it('compara por número e exige link com versão mínima', () => {
    expect(compareVersions('1.2', '1.10')).toBe(-1);
    expect(releaseErrors('1.1', '1.0', 'https://play.google.com/x').min).toMatch(/maior que a última/);
    expect(releaseErrors('1.0', '1.1', '').url).toMatch(/informe o link/);
    expect(releaseErrors('', '', '')).toEqual({});
    expect(releaseErrors('a', '', 'http://x').url).toMatch(/https/);
  });

  it('super admin salva com motivo', async () => {
    const { impl, calls } = mockFetch(
      (url, init) => (path(url) === 'admin/app-version/android' && init.method === 'PUT' ? json({ platform: 'android' }) : undefined),
      (url) => (path(url) === 'admin/app-version' ? json({ data: [] }) : undefined),
    );
    vi.stubGlobal('fetch', impl);
    renderPanel(<AppVersionPage />);
    await userEvent.click(await screen.findByTestId('admin.versao-app.edit-android'));
    await userEvent.type(screen.getByTestId('admin.versao-app.latest'), '1.1.0');
    await userEvent.type(screen.getByTestId('admin.versao-app.reason'), 'Nova versão no ar');
    await userEvent.click(screen.getByTestId('admin.versao-app.confirm'));
    await waitFor(() => expect(calls.some((c) => c.init.method === 'PUT')).toBe(true));
    expect(body(calls, 'PUT')).toEqual({ minVersion: null, latestVersion: '1.1.0', downloadUrl: null, reason: 'Nova versão no ar' });
  });
});

describe('ordem dos banners', () => {
  it('renumera quando todos vieram com posição 0', () => {
    const list = [{ id: 'a', position: 0 }, { id: 'b', position: 0 }, { id: 'c', position: 0 }];
    expect(reorderChanges(list, 2, -1)).toEqual([{ id: 'c', position: 1 }, { id: 'b', position: 2 }]);
    expect(reorderChanges(list, 0, -1)).toEqual([]);
  });
});
