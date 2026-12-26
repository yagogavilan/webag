import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import OrderScreen from '../app/(customer)/order/[id]';
import { ApiError } from '../src/api/problem';
import { sessionStore } from '../src/api/session';
import { orderFixture } from '../src/test/orders-fixtures';
import { renderScreen } from '../src/test/render';

const expoRouter = jest.requireMock('expo-router') as { __router: { push: jest.Mock }; useLocalSearchParams: jest.Mock };
const router = expoRouter.__router;

const mockOrder = jest.fn();
const mockReview = jest.fn();
jest.mock('../src/api/orders-api', () => ({
  fetchOrder: (...a: unknown[]) => mockOrder(...a),
  askNoShowReview: (...a: unknown[]) => mockReview(...a),
}));

const ORDER = '11111111-1111-4111-8111-111111111111';
const noShow = (over: Record<string, unknown> = {}) => ({ reason: 'nobody_home' as const, at: '2026-12-20T18:00:00Z', reviewRequestedAt: null, waivedAt: null, canRequestReview: true, ...over });
const cancelled = (over: Record<string, unknown> = {}) =>
  orderFixture({ status: 'cancelled', payment: { method: 'on_delivery', status: 'not_applicable' }, noShow: noShow(over) });

beforeEach(async () => {
  jest.clearAllMocks();
  mockOrder.mockReset();
  mockReview.mockReset();
  expoRouter.useLocalSearchParams.mockReturnValue({ id: ORDER });
  await sessionStore.setSession({ accessToken: 'a', refreshToken: 'r'.repeat(40), accessExpiresAt: Date.now() + 900_000, user: { id: 'u1', name: 'Maria', email: 'm@x.com', emailVerified: true } });
});

describe('Falta registrada e revisão (SEC-235, DEC-161 B1)', () => {
  it('diz que o bloqueio vale só na loja, envia o pedido de revisão e mostra "revisão pedida"', async () => {
    mockOrder.mockResolvedValue(cancelled());
    mockReview.mockResolvedValue(cancelled({ canRequestReview: false, reviewRequestedAt: '2026-12-21T12:00:00Z' }));
    await renderScreen(<OrderScreen />);
    expect(await screen.findByText(/bloqueiam novos pedidos só na loja Casa Bela/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('order.no-show-review'));
    const input = screen.getByTestId('order.no-show-message');
    expect(input.props.maxLength).toBe(300);
    await fireEvent.changeText(input, '  Eu estava em casa.  ');
    await fireEvent.press(screen.getByTestId('order.no-show-send'));
    await waitFor(() => expect(mockReview).toHaveBeenCalledWith(ORDER, 'Eu estava em casa.'));
    expect(await screen.findByTestId('order.no-show-requested')).toBeOnTheScreen();
    expect(screen.queryByTestId('order.no-show-review')).toBeNull();
  });

  it('falha no envio: o formulário continua aberto com o texto e dá para tentar de novo', async () => {
    mockOrder.mockResolvedValue(cancelled());
    mockReview.mockRejectedValue(new ApiError({ kind: 'server', status: 500, code: 'HTTP_500' }));
    await renderScreen(<OrderScreen />);
    await fireEvent.press(await screen.findByTestId('order.no-show-review'));
    await fireEvent.changeText(screen.getByTestId('order.no-show-message'), 'Eu estava em casa.');
    await fireEvent.press(screen.getByTestId('order.no-show-send'));
    expect(await screen.findByTestId('order.no-show-error')).toBeOnTheScreen();
    expect(screen.getByTestId('order.no-show-message').props.value).toBe('Eu estava em casa.');
  });

  it('falta desfeita: sem botão; e o link explica como funciona o bloqueio', async () => {
    mockOrder.mockResolvedValue(cancelled({ canRequestReview: false, waivedAt: '2026-12-22T10:00:00Z' }));
    await renderScreen(<OrderScreen />);
    expect(await screen.findByTestId('order.no-show-waived')).toBeOnTheScreen();
    expect(screen.queryByTestId('order.no-show-review')).toBeNull();
    await fireEvent.press(screen.getByTestId('order.no-show-learn'));
    expect(router.push).toHaveBeenCalledWith('/privacy/test-orders');
  });

  it('pedido sem falta não mostra o bloco', async () => {
    mockOrder.mockResolvedValue(orderFixture({ noShow: null }));
    await renderScreen(<OrderScreen />);
    expect(await screen.findByTestId('order.screen')).toBeOnTheScreen();
    expect(screen.queryByTestId('order.no-show')).toBeNull();
  });
});
