import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import ExchangeDetail from '../app/(customer)/exchange/[id]';
import NewExchangeScreen from '../app/(customer)/exchange/new';
import ConfirmedScreen from '../app/(customer)/confirmed/[orderId]';
import ReviewScreen from '../app/(customer)/review/[orderId]';
import { ApiError } from '../src/api/problem';
import { sessionStore } from '../src/api/session';
import { WEB_PUBLIC_URL } from '../src/features/checkout/config';
import { exchangeFixture, orderFixture } from '../src/test/orders-fixtures';
import { renderScreen } from '../src/test/render';

const expoRouter = jest.requireMock('expo-router') as { __router: { push: jest.Mock; replace: jest.Mock; back: jest.Mock }; useLocalSearchParams: jest.Mock };
const router = expoRouter.__router;
const ORDER_ID = '11111111-1111-4111-8111-111111111111';

const mockOptions = jest.fn();
const mockPlace = jest.fn();
const mockFetchExchange = jest.fn();
const mockReview = jest.fn();
jest.mock('../src/api/exchanges-api', () => ({
  fetchExchangeOptions: (...a: unknown[]) => mockOptions(...a),
  placeExchange: (...a: unknown[]) => mockPlace(...a),
  fetchExchange: (...a: unknown[]) => mockFetchExchange(...a),
  fetchExchangePayment: jest.fn(),
  payExchangeFee: jest.fn(),
  cancelMyExchange: jest.fn(),
  fetchExchanges: jest.fn(),
  sendReview: (...a: unknown[]) => mockReview(...a),
  uploadExchangePhoto: jest.fn(),
}));
const mockOrder = jest.fn();
jest.mock('../src/api/orders-api', () => ({ fetchOrder: (...a: unknown[]) => mockOrder(...a) }));

const login = () => sessionStore.setSession({ accessToken: 'a', refreshToken: 'r'.repeat(40), accessExpiresAt: Date.now() + 900_000, user: { id: 'u1', name: 'Maria', email: 'm@x.com', emailVerified: true } });

const options = (over: Record<string, unknown> = {}) => ({
  orderId: ORDER_ID,
  deliveredAt: '2026-11-18T12:00:00Z',
  pickupAvailable: true,
  items: [
    {
      orderItemId: 'oi1',
      name: 'Camiseta Básica',
      attributes: { Tamanho: 'M' },
      quantity: 1,
      openExchange: null,
      options: [
        { type: 'size_color', eligible: true, deadline: '2026-11-25T12:00:00Z', pickupFee: { amount: 500, currency: 'BRL' } },
        { type: 'defect', eligible: true, deadline: '2026-12-18T12:00:00Z' },
        { type: 'withdrawal', eligible: false, reason: { code: 'EXCHANGE_WINDOW_EXPIRED' }, deadline: '2026-11-12T12:00:00Z' },
      ],
      variants: [
        { variantId: 'vM', attributes: { Tamanho: 'M' }, available: true, current: true },
        { variantId: 'vG', attributes: { Tamanho: 'G' }, available: true, current: false },
        { variantId: 'vP', attributes: { Tamanho: 'P' }, available: false, current: false },
      ],
      ...over,
    },
  ],
});

beforeEach(async () => {
  jest.clearAllMocks();
  expoRouter.useLocalSearchParams.mockReturnValue({ orderId: ORDER_ID, id: 'x1' });
  mockOrder.mockResolvedValue(orderFixture({ status: 'delivered' }));
  await sessionStore.clear();
  await login();
});

const secondItem = (over: Record<string, unknown> = {}) => ({
  orderItemId: 'oi2',
  name: 'Calça Jeans',
  attributes: { Tamanho: '42' },
  quantity: 1,
  openExchange: null,
  options: [
    { type: 'size_color', eligible: true, deadline: '2026-11-25T12:00:00Z', pickupFee: { amount: 500, currency: 'BRL' } },
    { type: 'defect', eligible: true, deadline: '2026-12-18T12:00:00Z' },
  ],
  variants: [
    { variantId: 'v42', attributes: { Tamanho: '42' }, available: true, current: true },
    { variantId: 'v44', attributes: { Tamanho: '44' }, available: true, current: false },
  ],
  ...over,
});

describe('X1b. Pedir troca', () => {
  it('U8.4: pedido de 2 itens mostra os dois; escolher o 2º envia o orderItemId do 2º e zera motivo e novo tamanho', async () => {
    const base = options();
    mockOptions.mockResolvedValue({ ...base, items: [...base.items, secondItem()] });
    mockPlace.mockResolvedValue(exchangeFixture());
    await renderScreen(<NewExchangeScreen />);
    expect(await screen.findByTestId('exchange.item-oi1')).toBeOnTheScreen();
    expect(screen.getByTestId('exchange.item-oi2')).toBeOnTheScreen();
    // o 1º vem marcado
    expect(screen.getByTestId('exchange.item-oi1').props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByTestId('exchange.reason-size'));
    await fireEvent.press(screen.getByTestId('exchange.swap-vG'));
    await fireEvent.press(screen.getByTestId('exchange.item-oi2'));
    // trocou de item: sem motivo escolhido e sem seção de novo tamanho
    expect(screen.queryByTestId('exchange.swap')).toBeNull();
    expect(screen.getByTestId('exchange.reason-size').props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(screen.getByTestId('exchange.reason-size'));
    await fireEvent.press(screen.getByTestId('exchange.swap-v44'));
    await fireEvent.press(screen.getByTestId('exchange.submit'));
    await waitFor(() => expect(mockPlace).toHaveBeenCalledTimes(1));
    expect(mockPlace.mock.calls[0]?.[1]).toMatchObject({ orderItemId: 'oi2', newVariantId: 'v44' });
  });

  it('DEC-081: "Ver a política de trocas e reembolsos" abre a página pública pelo navegador do sistema; se não abrir, mostra o endereço', async () => {
    mockOptions.mockResolvedValue(options());
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
    await renderScreen(<NewExchangeScreen />);
    await fireEvent.press(await screen.findByTestId('exchange.policy-link'));
    expect(openURL).toHaveBeenCalledWith(`${WEB_PUBLIC_URL}/termos/trocas`);
    expect(screen.queryByTestId('legal.link-error')).toBeNull();
    openURL.mockRejectedValueOnce(new Error('sem navegador'));
    await fireEvent.press(screen.getByTestId('exchange.policy-link'));
    expect(await screen.findByTestId('legal.link-error')).toBeOnTheScreen();
    openURL.mockRestore();
  });

  it('U8.4: item sem opção de troca aparece cinza com o motivo e não é escolhido', async () => {
    const base = options();
    mockOptions.mockResolvedValue({ ...base, items: [...base.items, secondItem({ options: [{ type: 'size_color', eligible: false, reason: { code: 'EXCHANGE_WINDOW_EXPIRED' }, deadline: '2026-11-12T12:00:00Z' }] })] });
    await renderScreen(<NewExchangeScreen />);
    await fireEvent.press(await screen.findByTestId('exchange.item-oi2'));
    expect(await screen.findByTestId('exchange.reason-info')).toHaveTextContent('Prazo encerrado em 12 nov.');
    expect(screen.getByTestId('exchange.item-oi1').props.accessibilityState).toMatchObject({ checked: true });
  });

  it('U8.4: pedido de 1 item não ganha a seção de escolha', async () => {
    mockOptions.mockResolvedValue(options());
    await renderScreen(<NewExchangeScreen />);
    await screen.findByTestId('exchange.item-oi1');
    expect(screen.queryByTestId('exchange.items')).toBeNull();
    expect(screen.getByText('O que você quer trocar?')).toBeOnTheScreen();
  });

  it('motivo fora do prazo fica inerte e tocar explica, sem erro', async () => {
    mockOptions.mockResolvedValue(options());
    await renderScreen(<NewExchangeScreen />);
    await fireEvent.press(await screen.findByTestId('exchange.reason-regret'));
    expect(await screen.findByTestId('exchange.reason-info')).toHaveTextContent('Prazo encerrado em 12 nov.');
    expect(screen.queryByTestId('exchange.swap')).toBeNull();
  });

  it('tamanho errado levando à loja: escolhe o novo tamanho e envia sem digitar nada; nada é cobrado agora', async () => {
    mockOptions.mockResolvedValue(options());
    mockPlace.mockResolvedValue(exchangeFixture());
    await renderScreen(<NewExchangeScreen />);
    await fireEvent.press(await screen.findByTestId('exchange.reason-size'));
    expect(screen.getByTestId('exchange.pay-today')).toHaveTextContent('Hoje você paga R$ 0,00.');
    // sem estoque não seleciona
    expect(screen.getByTestId('exchange.swap-vP').props.accessibilityLabel).toBe('P, sem estoque, sem estoque'.replace(', sem estoque, sem estoque', ', sem estoque'));
    await fireEvent.press(screen.getByTestId('exchange.swap-vG'));
    await fireEvent.press(screen.getByTestId('exchange.submit'));
    await waitFor(() => expect(mockPlace).toHaveBeenCalledTimes(1));
    expect(mockPlace.mock.calls[0]?.[0]).toBe(ORDER_ID);
    expect(mockPlace.mock.calls[0]?.[1]).toMatchObject({ orderItemId: 'oi1', type: 'size_color', reasonCode: 'size', method: 'drop_at_store', resolution: 'replace', newVariantId: 'vG' });
    expect(mockPlace.mock.calls[0]?.[2]).toEqual(expect.any(String));
    expect(await screen.findByText('Pedido de troca enviado')).toBeOnTheScreen();
  });

  it('coleta em casa mostra a taxa e deixa claro que só é cobrada se a loja aprovar', async () => {
    mockOptions.mockResolvedValue(options());
    await renderScreen(<NewExchangeScreen />);
    await fireEvent.press(await screen.findByTestId('exchange.reason-size'));
    await fireEvent.press(screen.getByTestId('exchange.return-pickup'));
    expect(screen.getByTestId('exchange.fee-notice')).toHaveTextContent(/Você não paga nada agora/);
    expect(screen.getByTestId('exchange.fee-notice')).toHaveTextContent(/R\$ 5,00/);
  });

  it('PICKUP_NOT_AVAILABLE: mostra o motivo do servidor e o envio seguinte vai como "levar à loja"', async () => {
    mockOptions.mockResolvedValue(options());
    mockPlace
      .mockRejectedValueOnce(new ApiError({ kind: 'problem', status: 422, code: 'PICKUP_NOT_AVAILABLE', detail: 'Leve o item até a loja ou combine com o suporte.' }))
      .mockResolvedValueOnce(exchangeFixture());
    await renderScreen(<NewExchangeScreen />);
    await fireEvent.press(await screen.findByTestId('exchange.reason-size'));
    await fireEvent.press(screen.getByTestId('exchange.swap-vG'));
    await fireEvent.press(screen.getByTestId('exchange.return-pickup'));
    await fireEvent.press(screen.getByTestId('exchange.submit'));
    expect(await screen.findByText('Leve o item até a loja ou combine com o suporte.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('exchange.submit'));
    await waitFor(() => expect(mockPlace).toHaveBeenCalledTimes(2));
    expect(mockPlace.mock.calls[1]?.[1]).toMatchObject({ method: 'drop_at_store' });
  });

  it('botão sempre ativo: sem motivo ou sem foto, o erro aparece ao tocar', async () => {
    mockOptions.mockResolvedValue(options());
    await renderScreen(<NewExchangeScreen />);
    await fireEvent.press(await screen.findByTestId('exchange.submit'));
    expect(await screen.findByText('Escolha o motivo.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('exchange.reason-defect'));
    await fireEvent.press(screen.getByTestId('exchange.submit'));
    expect(await screen.findByText('Adicione ao menos 1 foto.')).toBeOnTheScreen();
    expect(mockPlace).not.toHaveBeenCalled();
  });

  it('sem estoque em nenhuma opção: oferece o reembolso', async () => {
    mockOptions.mockResolvedValue(options({ variants: [{ variantId: 'vM', attributes: { Tamanho: 'M' }, available: true, current: true }, { variantId: 'vP', attributes: { Tamanho: 'P' }, available: false, current: false }] }));
    await renderScreen(<NewExchangeScreen />);
    await fireEvent.press(await screen.findByTestId('exchange.reason-size'));
    expect(screen.getByTestId('exchange.swap-none-refund')).toBeOnTheScreen();
    expect(screen.getByTestId('exchange.submit')).toHaveTextContent('Pedir reembolso');
  });

  it('prazo vencido em tudo: mostra por escrito e leva à loja', async () => {
    mockOptions.mockResolvedValue(options({ options: [{ type: 'size_color', eligible: false, reason: { code: 'EXCHANGE_WINDOW_EXPIRED' } }, { type: 'defect', eligible: false }, { type: 'withdrawal', eligible: false }] }));
    await renderScreen(<NewExchangeScreen />);
    expect(await screen.findByTestId('exchange.expired')).toBeOnTheScreen();
  });

  it('erro de rede ao carregar: tentar de novo', async () => {
    mockOptions.mockRejectedValue(new Error('boom'));
    await renderScreen(<NewExchangeScreen />);
    expect(await screen.findByTestId('exchange.error', {}, { timeout: 4000 })).toBeOnTheScreen();
  });
});

describe('X2b. Acompanhar a troca', () => {
  it('aguardando a loja: próximo passo em uma frase e timeline', async () => {
    mockFetchExchange.mockResolvedValue(exchangeFixture());
    await renderScreen(<ExchangeDetail />);
    expect(await screen.findByTestId('exchange.next-step')).toHaveTextContent(/Aguardando a loja. Ela responde até/);
    expect(screen.getByTestId('exchange.timeline')).toBeOnTheScreen();
  });

  it('aprovada com taxa: extrato fechado pelo servidor e botão de pagar', async () => {
    mockFetchExchange.mockResolvedValue(exchangeFixture({ status: 'awaiting_fee', method: 'pickup_at_home', fee: { amount: 500, currency: 'BRL' }, difference: { amount: 1000, currency: 'BRL' }, totalDue: { amount: 1500, currency: 'BRL' }, feeDueAt: '2026-11-22T17:30:00Z' }));
    await renderScreen(<ExchangeDetail />);
    expect(await screen.findByTestId('exchange.fee-statement')).toHaveTextContent(/R\$ 15,00/);
    expect(screen.getByTestId('exchange.pay')).toHaveTextContent('Pagar com PIX · R$ 15,00');
  });

  it('recusada: motivo e o que fazer', async () => {
    mockFetchExchange.mockResolvedValue(exchangeFixture({ status: 'rejected', decisionReason: 'Produto com sinais de uso.' }));
    await renderScreen(<ExchangeDetail />);
    expect(await screen.findByTestId('exchange.rejected-reason')).toHaveTextContent(/Produto com sinais de uso\./);
  });
});

/** Tudo o que a tela escreve ou fala (texto e rótulos de acessibilidade), para provar o que NÃO aparece. */
const visibleText = (): string => {
  const out: string[] = [];
  const walk = (node: unknown): void => {
    if (node === null || node === undefined) return;
    if (typeof node === 'string') {
      out.push(node);
      return;
    }
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    const { props, children } = node as { props?: { accessibilityLabel?: unknown }; children?: unknown };
    if (typeof props?.accessibilityLabel === 'string') out.push(props.accessibilityLabel);
    walk(children);
  };
  walk(screen.toJSON());
  return out.join(' | ');
};

/** Dinheiro pelo app: reembolso, PIX, cartão, taxa ou coleta paga. */
const MONEY_WORDS = /reembols|PIX|cartão|estorn|taxa|Coleta em casa|R\$|você paga|falta pagar/i;

const directOrder = () => {
  const base = orderFixture();
  return orderFixture({ status: 'delivered', settlement: 'direct', payment: { ...base.payment, method: 'on_delivery' } });
};

/** Troca com tudo o que a tela paga mostraria, para o caso de o pedido dizer outra coisa (ou nada). */
const refundExchange = () => exchangeFixture({ status: 'completed', type: 'withdrawal', resolution: 'refund', refund: { amount: 8990, currency: 'BRL' }, difference: { amount: 1000, currency: 'BRL' } });

describe('Troca no teste fechado (pedido sem pagamento no app)', () => {
  it('pedir: sem coleta, taxa ou reembolso pelo app, inclusive ao desistir', async () => {
    mockOrder.mockResolvedValue(directOrder());
    mockOptions.mockResolvedValue(options({ options: [{ type: 'size_color', eligible: true, deadline: '2026-11-25T12:00:00Z' }, { type: 'defect', eligible: true }, { type: 'withdrawal', eligible: true, deadline: '2026-11-25T12:00:00Z' }] }));
    mockPlace.mockResolvedValue(exchangeFixture({ type: 'withdrawal' }));
    await renderScreen(<NewExchangeScreen />);
    await fireEvent.press(await screen.findByTestId('exchange.reason-regret'));
    expect(screen.queryByTestId('exchange.return-pickup')).toBeNull();
    expect(screen.getByTestId('exchange.pay-today')).toHaveTextContent('Nada é cobrado pelo app.');
    expect(screen.getByTestId('exchange.submit')).toHaveTextContent('Pedir devolução do valor');
    expect(screen.getByTestId('exchange.policy-link')).toHaveTextContent('Ver a política de trocas');
    expect(visibleText()).not.toMatch(MONEY_WORDS);
    await fireEvent.press(screen.getByTestId('exchange.reason-defect'));
    await fireEvent.press(screen.getByTestId('exchange.defect-prefer-refund'));
    expect(visibleText()).not.toMatch(MONEY_WORDS);
    await fireEvent.press(screen.getByTestId('exchange.reason-regret'));
    await fireEvent.press(screen.getByTestId('exchange.submit'));
    expect(await screen.findByText(/a loja|ela devolve o valor direto a você/)).toBeOnTheScreen();
    expect(visibleText()).not.toMatch(MONEY_WORDS);
  });

  it('pedir: enquanto o pedido carrega não há formulário nem texto de dinheiro', async () => {
    mockOrder.mockReturnValue(new Promise(() => undefined));
    mockOptions.mockResolvedValue(options());
    await renderScreen(<NewExchangeScreen />);
    expect(await screen.findByTestId('exchange.skeleton')).toBeOnTheScreen();
    await waitFor(() => expect(mockOptions).toHaveBeenCalled());
    expect(screen.queryByTestId('exchange.pay-today')).toBeNull();
    expect(screen.queryByTestId('exchange.submit')).toBeNull();
    expect(visibleText()).not.toMatch(MONEY_WORDS);
  });

  it('pedir: se o pedido falha, mostra erro com "tentar de novo" e nenhum texto de dinheiro', async () => {
    mockOrder.mockRejectedValue(new Error('boom'));
    mockOptions.mockResolvedValue(options());
    await renderScreen(<NewExchangeScreen />);
    expect(await screen.findByTestId('exchange.error', {}, { timeout: 4000 })).toBeOnTheScreen();
    expect(screen.queryByTestId('exchange.submit')).toBeNull();
    expect(visibleText()).not.toMatch(MONEY_WORDS);
    mockOrder.mockResolvedValue(directOrder());
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByTestId('exchange.pay-today')).toHaveTextContent('Nada é cobrado pelo app.');
  });

  it('acompanhar: troca concluída com devolução não fala em reembolso nem em valor pelo app', async () => {
    mockOrder.mockResolvedValue(directOrder());
    mockFetchExchange.mockResolvedValue(refundExchange());
    await renderScreen(<ExchangeDetail />);
    expect(await screen.findByTestId('exchange.direct-refund')).toHaveTextContent('A loja devolve o valor direto a você.');
    expect(screen.getByTestId('exchange.next-step')).toHaveTextContent(/a loja devolve direto a você/);
    expect(screen.getByText('Devolução do valor')).toBeOnTheScreen();
    expect(screen.getByText('Peça nova ou devolução')).toBeOnTheScreen();
    expect(visibleText()).not.toMatch(MONEY_WORDS);
  });

  it('acompanhar: o `settlement` da troca basta, mesmo com o pedido carregando (DEC-165)', async () => {
    mockOrder.mockReturnValue(new Promise(() => undefined));
    mockFetchExchange.mockResolvedValue({ ...refundExchange(), settlement: 'direct' });
    await renderScreen(<ExchangeDetail />);
    expect(await screen.findByTestId('exchange.direct-refund')).toHaveTextContent('A loja devolve o valor direto a você.');
    expect(screen.getByTestId('exchange.next-step')).toHaveTextContent(/a loja devolve direto a você/);
    expect(visibleText()).not.toMatch(MONEY_WORDS);
  });

  it('acompanhar: o `settlement` da troca vale mais que o pedido', async () => {
    mockOrder.mockResolvedValue(orderFixture({ status: 'delivered' }));
    mockFetchExchange.mockResolvedValue({ ...refundExchange(), settlement: 'direct' });
    await renderScreen(<ExchangeDetail />);
    expect(await screen.findByTestId('exchange.direct-refund')).toBeOnTheScreen();
    await waitFor(() => expect(mockOrder).toHaveBeenCalled());
    expect(visibleText()).not.toMatch(MONEY_WORDS);
  });

  it('pedir: o `settlement` das opções vale mais que o pedido', async () => {
    mockOrder.mockResolvedValue(orderFixture({ status: 'delivered' }));
    mockOptions.mockResolvedValue({ ...options(), settlement: 'direct' });
    await renderScreen(<NewExchangeScreen />);
    await fireEvent.press(await screen.findByTestId('exchange.reason-size'));
    expect(screen.getByTestId('exchange.pay-today')).toHaveTextContent('Nada é cobrado pelo app.');
    expect(screen.queryByTestId('exchange.return-pickup')).toBeNull();
    expect(visibleText()).not.toMatch(MONEY_WORDS);
  });

  it('acompanhar: com o pedido carregando, a troca aparece sem nenhum texto de dinheiro', async () => {
    mockOrder.mockReturnValue(new Promise(() => undefined));
    mockFetchExchange.mockResolvedValue(refundExchange());
    await renderScreen(<ExchangeDetail />);
    expect(await screen.findByTestId('exchange.next-step')).toHaveTextContent(/Troca concluída\./);
    expect(screen.queryByTestId('exchange.order-error')).toBeNull();
    expect(visibleText()).not.toMatch(MONEY_WORDS);
  });

  it('acompanhar: se o pedido falha, avisa, não mostra cobrança e "tentar de novo" libera o que for pago', async () => {
    mockOrder.mockRejectedValue(new Error('boom'));
    mockFetchExchange.mockResolvedValue(exchangeFixture({ status: 'awaiting_fee', method: 'pickup_at_home', fee: { amount: 500, currency: 'BRL' }, totalDue: { amount: 500, currency: 'BRL' }, feeDueAt: '2026-11-22T17:30:00Z' }));
    await renderScreen(<ExchangeDetail />);
    expect(await screen.findByTestId('exchange.order-error', {}, { timeout: 4000 })).toBeOnTheScreen();
    expect(screen.queryByTestId('exchange.fee-statement')).toBeNull();
    expect(screen.queryByTestId('exchange.pay')).toBeNull();
    expect(screen.queryByTestId('exchange.drop-at-store')).toBeNull();
    expect(screen.getByTestId('exchange.next-step')).toHaveTextContent(/Troca aprovada\./);
    expect(screen.getByTestId('exchange.next-step')).not.toHaveTextContent(/R\$|Pague/);
    mockOrder.mockResolvedValue(orderFixture({ status: 'delivered' }));
    await fireEvent.press(screen.getByTestId('exchange.order-retry'));
    expect(await screen.findByTestId('exchange.fee-statement')).toHaveTextContent(/R\$ 5,00/);
  });
});

describe('S6. Pedido confirmado', () => {
  it('mostra número, previsão e leva ao acompanhamento; avisos são opcionais', async () => {
    await renderScreen(<ConfirmedScreen />);
    expect(await screen.findByTestId('confirmed.title')).toHaveTextContent('Pedido feito.');
    expect(await screen.findByTestId('confirmed.order-number')).toHaveTextContent('Pedido #1042');
    expect(screen.getByTestId('confirmed.estimate')).toHaveTextContent(/Chega entre\d{2}:\d{2} – \d{2}:\d{2}/);
    expect(await screen.findByTestId('confirmed.push-enable')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('confirmed.track'));
    expect(router.replace).toHaveBeenCalledWith({ pathname: '/order/[id]', params: { id: ORDER_ID } });
  });

  it('retirada: mostra o código de 4 dígitos lido dígito a dígito', async () => {
    mockOrder.mockResolvedValue(orderFixture({ mode: 'pickup', delivery: null, pickup: { address: 'Rua das Palmeiras, 120', instructions: null, code: '4821', prepMinMinutes: 20, prepMaxMinutes: 30 } }));
    await renderScreen(<ConfirmedScreen />);
    const code = await screen.findByTestId('confirmed.pickup-code');
    expect(code.props.accessibilityLabel).toBe('Seu código de retirada: 4 8 2 1');
  });
});

describe('Avaliação com "como vestiu"', () => {
  it('peça com tamanho pergunta como vestiu e envia nota, ajuste e comentário', async () => {
    mockReview.mockResolvedValue({});
    await renderScreen(<ReviewScreen />);
    await fireEvent.press(await screen.findByTestId('review.star-4'));
    await fireEvent.press(screen.getByTestId('review.fit-small'));
    await fireEvent.press(screen.getByTestId('review.submit'));
    await waitFor(() => expect(mockReview).toHaveBeenCalledWith(ORDER_ID, { rating: 4, fit: 'small', productId: 'p1' }));
    expect(router.back).toHaveBeenCalled();
  });

  it('sem nota: pede a nota ao tocar', async () => {
    await renderScreen(<ReviewScreen />);
    await fireEvent.press(await screen.findByTestId('review.submit'));
    expect(await screen.findByText('Escolha uma nota de 1 a 5.')).toBeOnTheScreen();
    expect(mockReview).not.toHaveBeenCalled();
  });
});
