import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FinancePage } from '@/features/finance/finance-page';
import { onboardingRedirect } from '@/features/lojista/onboarding/onboarding-page';
import { missingItems } from '@/features/lojista/onboarding/review';
import type { StoreOrderSummary } from '@/lib/api/orders';
import { isStoreLive } from '@/lib/lojista-access';
import { nextStep } from '@/lib/orders/status';
import { fakeStore, renderLojista, storeHandlers } from '../../../test/lojista';
import { json, mockFetch } from '../../../test/render';
import { OrderCard } from './order-card';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => '/lojista/pedidos' }));
afterEach(() => vi.unstubAllGlobals());

const money = (amount: number) => ({ amount, currency: 'BRL' as const });
const store = fakeStore({ id: 's1', status: 'live', step: 4, name: 'Casa Bela', direct: true });
const order = (over: Partial<StoreOrderSummary> = {}): StoreOrderSummary => ({
  id: 'o1',
  number: 'WB-4K7P2',
  status: 'out_for_delivery',
  mode: 'delivery',
  settlement: 'direct',
  deliveryBy: 'store',
  createdAt: new Date().toISOString(),
  paidAt: new Date().toISOString(),
  acceptDeadlineAt: null,
  customerFirstName: 'Carla',
  itemCount: 1,
  firstItemName: 'Camiseta',
  total: money(8990),
  allowedActions: ['complete', 'cancel'],
  ...over,
});

describe('próximo passo no pedido sem pagamento (WB-402)', () => {
  const base = { mode: 'delivery' as const, deliveryBy: 'store' as const };
  it('entrega pela loja: separar, sair, confirmar com código', () => {
    expect(nextStep({ ...base, status: 'accepted', allowedActions: ['prepare', 'dispatch'] })?.label).toBe('Iniciar separação');
    expect(nextStep({ ...base, status: 'in_preparation', allowedActions: ['dispatch', 'cancel'] })).toMatchObject({ to: 'out_for_delivery', label: 'Saiu para entrega' });
    expect(nextStep({ ...base, status: 'out_for_delivery', allowedActions: ['complete'] })?.label).toBe('Confirmar entrega');
  });
  it('retirada: marcar pronto e entregar ao cliente; entrega da Webag não muda', () => {
    expect(nextStep({ mode: 'pickup', deliveryBy: 'store', status: 'in_preparation', allowedActions: ['ready'] })?.label).toBe('Marcar pronto para retirar');
    expect(nextStep({ mode: 'pickup', deliveryBy: 'store', status: 'ready_for_pickup', allowedActions: ['complete'] })?.label).toBe('Entregar ao cliente');
    expect(nextStep({ mode: 'delivery', deliveryBy: 'webag', status: 'out_for_delivery', allowedActions: [] })).toBeNull();
  });
});

describe('cartão do pedido de teste (DEC-151)', () => {
  const server = (calls = mockFetch((url, init) => (init.method === 'POST' ? json({ ...order(), items: [], timeline: [] }) : undefined), ...storeHandlers(store))) => calls;

  it('mostra a comissão simulada no cartão; sem permissão de ver valores não mostra (WB-417)', () => {
    vi.stubGlobal('fetch', server().impl);
    const view = renderLojista(<ul><OrderCard order={order({ commission: money(899), commissionSimulated: true })} now={Date.now()} online /></ul>).result;
    expect(screen.getByTestId('lojista.orders.card-o1-commission')).toHaveTextContent('8,99');
    view.unmount();
    renderLojista(<ul><OrderCard order={order({ commission: null })} now={Date.now()} online /></ul>);
    expect(screen.queryByTestId('lojista.orders.card-o1-commission')).not.toBeInTheDocument();
  });

  it('diz "não cobrar", nunca "Pago no app", e confirma a entrega só com o código', async () => {
    const { impl, calls } = server();
    vi.stubGlobal('fetch', impl);
    renderLojista(<ul><OrderCard order={order()} now={Date.now()} online /></ul>);
    expect(screen.getByTestId('lojista.orders.card-o1-test')).toHaveTextContent('Pedido de teste: não cobrar');
    expect(screen.queryByText('Pago no app')).not.toBeInTheDocument();
    expect(screen.getByText('Entrega pela loja')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('lojista.orders.card-o1-next'));
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Confirmar entrega' })).toBeInTheDocument());
    await userEvent.click(screen.getByTestId('lojista.order.pickup-code-submit'));
    expect(screen.getByText('Digite os 4 dígitos do código do cliente.')).toBeInTheDocument();
    expect(calls.some((c) => c.init.method === 'POST')).toBe(false);
    await userEvent.type(screen.getByLabelText(/dígito 1|Código do cliente/i, { selector: 'input' }), '4321');
    await waitFor(() => expect(calls.some((c) => c.init.method === 'POST')).toBe(true));
    const post = calls.find((c) => c.init.method === 'POST')!;
    expect(post.url.pathname).toBe('/api/proxy/lojista/stores/s1/orders/o1/status');
    expect(JSON.parse(String(post.init.body))).toEqual({ status: 'delivered', pickupCode: '4321' });
  });

  it('cliente ausente confirma e manda `customerAbsent`; cedo demais mostra o que a API diz', async () => {
    const { impl, calls } = server(mockFetch((url, init) => (init.method === 'POST' ? json({ code: 'CUSTOMER_ABSENT_TOO_EARLY', title: 'x', status: 409, detail: 'Só é possível 10 minutos depois de "saiu para entrega".' }, 409) : undefined), ...storeHandlers(store)));
    vi.stubGlobal('fetch', impl);
    renderLojista(<ul><OrderCard order={order()} now={Date.now()} online /></ul>);
    await userEvent.click(screen.getByTestId('lojista.orders.card-o1-absent'));
    await userEvent.click(screen.getByTestId('lojista.order.absent-confirm'));
    expect(await screen.findByText(/10 minutos depois/)).toBeInTheDocument();
    const post = calls.find((c) => c.init.method === 'POST')!;
    expect(post.url.pathname).toBe('/api/proxy/lojista/stores/s1/orders/o1/cancel');
    expect(JSON.parse(String(post.init.body))).toEqual({ reason: 'Cliente ausente na entrega', customerAbsent: true });
  });
});

describe('cadastro sem conta de recebimento (WB-401 C2)', () => {
  const draft = fakeStore({ step: 4, direct: true });
  it('não exige a etapa 4 nem a lista como pendência, e a loja fica no ar sem conta', () => {
    expect(onboardingRedirect(draft, '4', false)).toBe('/lojista/onboarding/revisao');
    expect(missingItems(draft).some((item) => item.step === 4)).toBe(false);
    expect(isStoreLive({ status: 'approved', hasActiveProduct: true, direct: true, payout: draft.payout })).toBe(true);
    expect(isStoreLive({ status: 'approved', hasActiveProduct: true, payout: draft.payout })).toBe(false);
  });
});

describe('financeiro do lojista no teste (WB-417)', () => {
  it('mostra o resultado simulado, sem recebimentos nem "Você recebe"', async () => {
    const summary = { period: {}, sales: { orders: 1, gross: money(10600), averageTicket: money(10600) }, commission: { charged: money(0), returned: money(0), net: money(0) }, providerFees: money(0), refunds: money(0), net: money(0), receivable: {}, simulated: { orders: 1, gross: money(10000), deliveryFee: money(600), commission: money(1000), result: money(9600) } };
    const api = { id: 's1', status: 'approved', documentType: 'cpf', document: '', legalName: null, name: 'Casa Bela', phone: null, whatsapp: null, mainCategoryId: null, address: null, reviewItems: [], submittedAt: null, decisionReason: null, createdAt: '2026-12-01T00:00:00Z', role: 'owner', paymentAccountRequired: false };
    vi.stubGlobal(
      'fetch',
      mockFetch(
        (url) => (url.pathname.endsWith('/stores/mine') ? json({ data: [api] }) : undefined),
        (url) => (url.pathname.endsWith('/finance/summary') ? json(summary) : undefined),
      ).impl,
    );
    renderLojista(<FinancePage />);
    expect(await screen.findByTestId('lojista.financeiro.kpi-result')).toHaveTextContent('96,00');
    expect(screen.getByTestId('lojista.financeiro.sim-commission')).toHaveTextContent('10,00');
    expect(screen.getByText('Simulada, não cobrada')).toBeInTheDocument();
    expect(screen.queryByTestId('lojista.financeiro.tab-payments')).not.toBeInTheDocument();
    expect(screen.queryByText('Você recebe')).not.toBeInTheDocument();
  });
});
