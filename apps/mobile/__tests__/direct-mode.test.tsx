import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import CartScreen from '../app/(customer)/cart';
import CheckoutScreen from '../app/(customer)/checkout';
import ConfirmedScreen from '../app/(customer)/confirmed/[orderId]';
import OrderScreen from '../app/(customer)/order/[id]';
import { ApiError } from '../src/api/problem';
import { sessionStore } from '../src/api/session';
import { cartActions } from '../src/features/cart/store';
import { modeStore } from '../src/features/catalog/queries';
import { toCheckoutFailure } from '../src/features/checkout/errors';
import { seedAddress, serverCart } from '../src/test/fixtures';
import { orderFixture } from '../src/test/orders-fixtures';
import { renderScreen } from '../src/test/render';

const expoRouter = jest.requireMock('expo-router') as { __router: { push: jest.Mock; replace: jest.Mock }; useLocalSearchParams: jest.Mock };
const router = expoRouter.__router;

const mockFetchCart = jest.fn();
jest.mock('../src/api/cart-api', () => ({ fetchCart: (...a: unknown[]) => mockFetchCart(...a), acceptCartChanges: jest.fn(), putCartItem: jest.fn(), mergeGuestCart: jest.fn() }));
const mockPlace = jest.fn();
const mockOrder = jest.fn();
const mockCancel = jest.fn();
jest.mock('../src/api/orders-api', () => ({
  placeOrder: (...a: unknown[]) => mockPlace(...a),
  startCardIntent: jest.fn(),
  fetchOrder: (...a: unknown[]) => mockOrder(...a),
  fetchOrders: jest.fn(),
  cancelMyOrder: (...a: unknown[]) => mockCancel(...a),
}));
const mockMe = jest.fn();
jest.mock('../src/api/me-api', () => ({ fetchMe: () => mockMe() }));

const ORDER = '11111111-1111-4111-8111-111111111111';
const money = (amount: number) => ({ amount, currency: 'BRL' as const });

/** Sacola do modo do teste: paga na entrega, sem taxa de serviço e sem cupom. */
const directCart = (over: Record<string, unknown> = {}) =>
  serverCart({
    paymentOptions: ['on_delivery'],
    summary: { subtotal: money(17980), delivery: money(500), deliveryEstimated: false, freeShipping: false, serviceFee: money(0), discount: money(0), total: money(18480), minimumTotalApplied: false, platformDiscountCapped: false, missingForMinimum: null },
    checkout: { canCheckout: true, blockers: [], opensAt: null, testMaxOrder: money(100000) },
    ...over,
  });

const directOrder = (over: Parameters<typeof orderFixture>[0] = {}) =>
  orderFixture({
    payment: { method: 'on_delivery', status: 'not_applicable' },
    summary: { subtotal: money(17980), delivery: money(500), deliveryEstimated: false, freeShipping: false, serviceFee: money(0), discount: money(0), total: money(18480), minimumTotalApplied: false, platformDiscountCapped: false, missingForMinimum: null },
    ...over,
  });

const login = (emailVerified = true) =>
  sessionStore.setSession({ accessToken: 'a', refreshToken: 'r'.repeat(40), accessExpiresAt: Date.now() + 900_000, user: { id: 'u1', name: 'Maria', email: 'm@x.com', emailVerified } });

beforeEach(async () => {
  jest.clearAllMocks();
  mockFetchCart.mockReset();
  mockPlace.mockReset();
  mockOrder.mockReset();
  mockCancel.mockReset();
  mockFetchCart.mockResolvedValue(directCart());
  mockMe.mockResolvedValue({ id: 'u1', name: 'Maria', email: 'm@x.com', phone: '11987654321' });
  expoRouter.useLocalSearchParams.mockReturnValue({ id: ORDER, orderId: ORDER });
  await sessionStore.clear();
  await seedAddress('full', true);
  await cartActions.clear();
  await modeStore.set('delivery');
});

const problem = (status: number, code: string, detail?: string, body: Record<string, unknown> = {}) => new ApiError({ kind: 'problem', status, code, ...(detail ? { detail } : {}), body } as never);

async function place() {
  await login();
  await renderScreen(<CheckoutScreen />);
  await fireEvent.press(await screen.findByTestId('checkout.submit'));
}

describe('Revisar pedido no modo do teste (WB-400)', () => {
  it('avisa, na hora de pedir, que a loja vê o telefone e leva à explicação (DEC-159)', async () => {
    await login();
    await renderScreen(<CheckoutScreen />);
    expect(await screen.findByTestId('checkout.contact-privacy')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('checkout.privacy-more'));
    expect(router.push).toHaveBeenCalledWith('/privacy/test-orders');
  });

  it('avisa que nada será cobrado e não pede cartão, CPF, Pix nem troco', async () => {
    await login();
    await renderScreen(<CheckoutScreen />);
    expect(await screen.findByTestId('checkout.test-notice')).toBeOnTheScreen();
    expect(screen.getByText('Período de teste: nada será cobrado')).toBeOnTheScreen();
    expect(screen.getByText('A Webag não pede dados de cartão, CPF nem Pix.')).toBeOnTheScreen();
    expect(screen.getByText('Pagar na entrega, direto à loja')).toBeOnTheScreen();
    expect(await screen.findByText('(11) 98765-4321')).toBeOnTheScreen();
    expect(screen.queryByTestId('checkout.pay-pix')).toBeNull();
    expect(screen.queryByTestId('checkout.pay-card')).toBeNull();
    expect(screen.queryByTestId('checkout.cpf-input')).toBeNull();
    expect(screen.queryByText(/troco/i)).toBeNull();
    expect(screen.queryByText('Taxa de serviço')).toBeNull();
    expect(screen.getByRole('button', { name: 'Fazer pedido' })).toBeOnTheScreen();
  });

  it('retirada: "Pagar na retirada, direto à loja" e código sem falar em pagamento', async () => {
    await login();
    await renderScreen(<CheckoutScreen />);
    await fireEvent.press(await screen.findByTestId('checkout.mode-pickup'));
    expect(await screen.findByText('Pagar na retirada, direto à loja')).toBeOnTheScreen();
    expect(screen.getByText('Você recebe um código de 4 dígitos para pegar o pedido na loja.')).toBeOnTheScreen();
  });

  it('envia só `on_delivery` (sem cartão nem documento), com idempotência, e abre "Pedido enviado"', async () => {
    mockPlace.mockResolvedValue(directOrder());
    await place();
    await waitFor(() => expect(mockPlace).toHaveBeenCalledTimes(1));
    const body = mockPlace.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(body).toMatchObject({ paymentMethod: 'on_delivery', mode: 'delivery', cartRevision: 3, expectedTotalCents: 18480 });
    expect(body).not.toHaveProperty('card');
    expect(body).not.toHaveProperty('payerDocument');
    expect(String(mockPlace.mock.calls[0]?.[1]).length).toBeGreaterThanOrEqual(8);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/confirmed/[orderId]', params: { orderId: ORDER } }));
  });

  it('toque duplo cria um pedido só; falha de rede mantém a sacola e reenvia a MESMA chave', async () => {
    mockPlace.mockRejectedValueOnce(new ApiError({ kind: 'network' }));
    await place();
    expect(await screen.findByTestId('checkout.error-banner')).toBeOnTheScreen();
    let release: (order: unknown) => void = () => undefined;
    mockPlace.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    const button = screen.getByTestId('checkout.submit');
    await fireEvent.press(button);
    await fireEvent.press(button);
    expect(mockPlace).toHaveBeenCalledTimes(2);
    expect(mockPlace.mock.calls[1]?.[1]).toBe(mockPlace.mock.calls[0]?.[1]);
    await act(async () => release(directOrder()));
    await waitFor(() => expect(router.replace).toHaveBeenCalledTimes(1));
  });

  it('antiabuso: pedido em andamento leva ao pedido; bloqueio leva ao suporte; teto leva à sacola', async () => {
    mockPlace.mockRejectedValueOnce(problem(409, 'OPEN_ORDER_LIMIT', 'Conclua ou cancele um.', { orderId: ORDER }));
    await place();
    expect(await screen.findByText('Você já tem um pedido em andamento. Conclua ou cancele para pedir de novo.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver pedido' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/order/[id]', params: { id: ORDER } });

    // Corpo como a API manda (SEC-235): o bloqueio é da loja e `orderId` aponta o pedido onde se pede a revisão
    const detail = 'Esta loja registrou que você não recebeu pedidos anteriores. Você pode pedir em outras lojas ou abrir o pedido e pedir uma revisão.';
    mockPlace.mockRejectedValueOnce(problem(422, 'ORDERS_BLOCKED', detail, { orderId: ORDER }));
    await fireEvent.press(screen.getByTestId('checkout.submit'));
    expect(await screen.findByText(detail)).toBeOnTheScreen();
    router.push.mockClear();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver pedido e pedir revisão' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/order/[id]', params: { id: ORDER } });

    // sem `orderId`: o caminho é o suporte
    mockPlace.mockRejectedValueOnce(problem(422, 'ORDERS_BLOCKED'));
    await fireEvent.press(screen.getByTestId('checkout.submit'));
    expect(await screen.findByText(/Pedidos bloqueados só nesta loja/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Falar com o suporte' }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/help'));

    mockPlace.mockRejectedValueOnce(problem(429, 'DAILY_ORDER_LIMIT', 'Você chegou ao limite de pedidos de hoje neste período de teste.'));
    await fireEvent.press(screen.getByTestId('checkout.submit'));
    // o texto é o da spec §6.2, mesmo que o `detail` do servidor ainda fale em "hoje"; sem "Tentar de novo"
    expect(await screen.findByText('Você chegou ao limite de pedidos em 24 horas neste teste. Sua sacola continua salva: tente de novo mais tarde.')).toBeOnTheScreen();
    expect(screen.queryByText(/amanhã|de hoje/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tentar de novo' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Voltar à sacola' })).toBeOnTheScreen();

    mockPlace.mockRejectedValueOnce(problem(422, 'DIRECT_ORDER_LIMIT', 'No período de teste o pedido vai até R$ 1.000,00.'));
    await fireEvent.press(screen.getByTestId('checkout.submit'));
    expect(await screen.findByText('No período de teste o pedido vai até R$ 1.000,00.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver sacola' }));
    expect(router.replace).toHaveBeenCalledWith('/cart');
  });

  it('acima do teto já na sacola: diz o valor e não envia', async () => {
    mockFetchCart.mockResolvedValue(directCart({ checkout: { canCheckout: false, blockers: ['ABOVE_TEST_LIMIT'], opensAt: null, testMaxOrder: money(10000) } }));
    await login();
    await renderScreen(<CheckoutScreen />);
    expect(await screen.findByText(/No período de teste o pedido vai até R\$\s100,00\./)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('checkout.submit'));
    expect(mockPlace).not.toHaveBeenCalled();
    expect(router.replace).toHaveBeenCalledWith('/cart');
  });

  it('e-mail não confirmado: confirma antes de pedir, com a sacola mantida', async () => {
    await login(false);
    await renderScreen(<CheckoutScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Confirmar e-mail para pedir' }));
    expect(router.push).toHaveBeenCalledWith('/verify-email');
    expect(mockPlace).not.toHaveBeenCalled();
  });

  it('422 EMAIL_UNVERIFIED no pedido: avisa, leva à confirmação e, confirmado, volta a oferecer "Fazer pedido"', async () => {
    mockPlace.mockRejectedValueOnce(problem(422, 'EMAIL_UNVERIFIED'));
    await place();
    expect(await screen.findByText('Falta confirmar seu e-mail para fazer o pedido. Sua sacola continua salva.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Confirmar e-mail para pedir' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Confirmar e-mail' }));
    expect(router.push).toHaveBeenCalledWith('/verify-email');
    await act(async () => void (await sessionStore.updateUser({ emailVerified: true })));
    expect(screen.queryByTestId('checkout.email-banner')).toBeNull();
    expect(screen.getByRole('button', { name: 'Fazer pedido' })).toBeOnTheScreen();
  });

  it('NOT_INVITED no pedido: texto do convite por e-mail e caminho para o suporte', async () => {
    mockPlace.mockRejectedValueOnce(problem(403, 'NOT_INVITED'));
    await place();
    expect(await screen.findByText('O teste é fechado e o e-mail desta conta não está na lista de convidados. Fale com o suporte.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Falar com o suporte' }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/help'));
  });

  it('o admin ligou o pagamento com a tela aberta: relê a sacola e passa ao fluxo com PIX e cartão', async () => {
    mockPlace.mockRejectedValueOnce(problem(409, 'PAYMENT_UNAVAILABLE'));
    await login();
    await renderScreen(<CheckoutScreen />);
    await screen.findByTestId('checkout.submit');
    mockFetchCart.mockResolvedValue(serverCart({ paymentOptions: ['pix', 'card'] }));
    await fireEvent.press(screen.getByTestId('checkout.submit'));
    expect(await screen.findByTestId('checkout.pay-pix')).toBeOnTheScreen();
    expect(screen.queryByTestId('checkout.test-notice')).toBeNull();
  });

  it('códigos do servidor viram ações conhecidas; `orderId` inválido não vira rota', () => {
    expect(toCheckoutFailure(problem(409, 'OPEN_ORDER_LIMIT', undefined, { orderId: '../../x' }))).toEqual({ kind: 'open-orders', orderId: null });
    expect(toCheckoutFailure(problem(422, 'DELIVERY_UNAVAILABLE'))).toEqual({ kind: 'blocked', message: 'Esta loja não entrega. Escolha retirar na loja.' });
    expect(toCheckoutFailure(problem(409, 'PAYMENT_UNAVAILABLE'))).toEqual({ kind: 'mode-changed' });
    expect(toCheckoutFailure(problem(403, 'NOT_INVITED'))).toEqual({ kind: 'not-invited' });
  });
});

describe('Sacola no modo do teste', () => {
  it('sem cupom, com o aviso e "Revisar pedido"', async () => {
    await login();
    await renderScreen(<CartScreen />);
    expect(await screen.findByTestId('cart.test-notice')).toBeOnTheScreen();
    expect(screen.queryByText('Tem um cupom?')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Revisar pedido' }));
    expect(router.push).toHaveBeenCalledWith('/checkout');
  });

  it('com pagamento no app nada muda: cupom e "Ir para o pagamento"', async () => {
    mockFetchCart.mockResolvedValue(serverCart());
    await login();
    await renderScreen(<CartScreen />);
    expect(await screen.findByRole('button', { name: 'Ir para o pagamento' })).toBeOnTheScreen();
    expect(screen.getByText('Tem um cupom?')).toBeOnTheScreen();
    expect(screen.queryByTestId('cart.test-notice')).toBeNull();
  });
});

describe('Depois de pedir (modo do teste)', () => {
  it('"Pedido enviado": a loja ainda vai aceitar e nada é cobrado', async () => {
    mockOrder.mockResolvedValue(directOrder());
    await login();
    await renderScreen(<ConfirmedScreen />);
    expect(await screen.findByText(/R\$\s184,80 · teste, nada será cobrado/)).toBeOnTheScreen();
    expect(screen.getByText('Pedido enviado.')).toBeOnTheScreen();
    expect(screen.getByText('A loja ainda vai aceitar.')).toBeOnTheScreen();
  });

  it('acompanhamento em 4 etapas: a loja leva o pedido, com o código, sem motoboy', async () => {
    mockOrder.mockResolvedValue(
      directOrder({
        status: 'out_for_delivery',
        allowedActions: ['contact_store'],
        tracking: { status: 'out_for_delivery', courierFirstName: null, attempts: 1, failReason: null, deliveryCode: '4827', timeline: [] } as never,
      }),
    );
    await login();
    await renderScreen(<OrderScreen />);
    expect(await screen.findByText('Etapa 3 de 4 · A caminho')).toBeOnTheScreen();
    expect(screen.getAllByText('A loja está levando o seu pedido').length).toBeGreaterThan(0);
    expect(screen.getByLabelText('Código de entrega: 4 8 2 7')).toBeOnTheScreen();
    expect(screen.getByText('Fale este código a quem entregar só quando o pedido estiver na sua mão.')).toBeOnTheScreen();
    expect(screen.getByTestId('order.step-4')).toBeOnTheScreen();
    expect(screen.queryByTestId('order.step-5')).toBeNull();
    expect(screen.queryByText(/motoboy|estorno|reembolso/i)).toBeNull();
    expect(screen.getByTestId('order.test-notice')).toBeOnTheScreen();
  });

  it('retirada pronta: "Pronto para retirar", código e endereço da loja', async () => {
    mockOrder.mockResolvedValue(
      directOrder({
        mode: 'pickup',
        delivery: null,
        status: 'ready_for_pickup',
        allowedActions: ['contact_store'],
        pickup: { address: 'Av. Dr. Lúcio, 88', instructions: null, code: '1234', prepMinMinutes: 20, prepMaxMinutes: 30 },
      }),
    );
    await login();
    await renderScreen(<OrderScreen />);
    expect((await screen.findAllByText('Pronto para retirar')).length).toBeGreaterThan(0);
    expect(screen.getByText('Fale este código na loja para pegar o pedido.')).toBeOnTheScreen();
    expect(screen.getByText('Retirar em Av. Dr. Lúcio, 88')).toBeOnTheScreen();
  });

  it('loja recusou: "Nada foi cobrado" e "Ver outras lojas"', async () => {
    mockOrder.mockResolvedValue(directOrder({ status: 'refused', allowedActions: [], cancellation: { by: 'store', reason: 'Sem estoque', at: '2026-11-18T17:35:00Z' } }));
    await login();
    await renderScreen(<OrderScreen />);
    expect(await screen.findByText('A loja não aceitou o pedido. Nada foi cobrado.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Ver outras lojas' })).toBeOnTheScreen();
    expect(screen.queryByTestId('order.test-notice')).toBeNull();
  });

  it('cancelar: o diálogo e o aviso dizem que nada foi cobrado', async () => {
    mockOrder.mockResolvedValue(directOrder());
    mockCancel.mockResolvedValue(directOrder({ status: 'cancelled' }));
    await login();
    await renderScreen(<OrderScreen />);
    await fireEvent.press(await screen.findByTestId('order.cancel'));
    expect(screen.getByText('Nada foi cobrado. A loja é avisada na hora.')).toBeOnTheScreen();
    await act(async () => void fireEvent.press(screen.getByTestId('order.cancel-confirm')));
    expect(await screen.findByText('Pedido cancelado. Nada foi cobrado.')).toBeOnTheScreen();
  });
});
