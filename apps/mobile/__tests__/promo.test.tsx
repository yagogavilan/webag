import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import PromoScreen from '../app/(customer)/promo/[id]';
import { ApiError } from '../src/api/problem';
import { renderScreen } from '../src/test/render';

const expoRouter = jest.requireMock('expo-router') as { __router: { push: jest.Mock; replace: jest.Mock }; useLocalSearchParams: jest.Mock };
const router = expoRouter.__router;

const mockPage = jest.fn();
jest.mock('../src/api/catalog-api', () => ({ fetchPromoPage: (...a: unknown[]) => mockPage(...a) }));

const money = (amount: number) => ({ amount, currency: 'BRL' });
const page = (over: Record<string, unknown> = {}) => ({
  id: 'pp1',
  title: 'Semana de ofertas',
  text: 'Descontos direto das lojas',
  image: { urls: {} },
  endsAt: '2027-01-31T15:00:00Z',
  items: [
    { type: 'product', id: 'p1', name: 'Tênis Corrida', image: { urls: {} }, price: money(8100), originalPrice: money(10000), discountPercent: 19, storeId: 's1', storeName: 'Casa Bela' },
    { type: 'store', id: 's2', name: 'Moda Prima', image: { urls: {} }, price: null, originalPrice: null, discountPercent: null, storeId: 's2', storeName: 'Moda Prima' },
  ],
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockPage.mockReset();
  expoRouter.useLocalSearchParams.mockReturnValue({ id: 'pp1' });
});

describe('Página de promoção (WB-412)', () => {
  it('título, texto, validade e itens na ordem do admin, com o preço vigente; abre produto e loja', async () => {
    mockPage.mockResolvedValue(page());
    await renderScreen(<PromoScreen />);
    expect(await screen.findByText('Semana de ofertas')).toBeOnTheScreen();
    expect(screen.getByText('Descontos direto das lojas')).toBeOnTheScreen();
    expect(screen.getByTestId('promo.ends')).toHaveTextContent('Até 31/01');
    expect(screen.getAllByTestId(/^promo\.item-/).map((n) => n.props.testID)).toEqual(['promo.item-p1', 'promo.item-s2']);
    expect(screen.getByLabelText('R$ 81,00, de R$ 100,00, 19% de desconto')).toBeOnTheScreen();
    expect(screen.getByText('Preço e estoque são da loja e podem mudar.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('promo.item-p1'));
    expect(router.push).toHaveBeenCalledWith('/product/p1');
    await fireEvent.press(screen.getByTestId('promo.item-s2'));
    expect(router.push).toHaveBeenCalledWith('/store/s2');
  });

  it('esqueleto enquanto carrega', async () => {
    mockPage.mockReturnValue(new Promise(() => undefined));
    await renderScreen(<PromoScreen />);
    expect(screen.getByTestId('promo.skeleton')).toBeOnTheScreen();
  });

  it.each([
    [410, 'PROMO_ENDED'],
    [404, 'NOT_FOUND'],
  ])('%s sem motivo conhecido: não afirma que terminou e oferece "Ver ofertas" (WB-412 C4)', async (status, code) => {
    mockPage.mockRejectedValue(new ApiError({ kind: 'problem', status, code }));
    await renderScreen(<PromoScreen />);
    expect(await screen.findByText('Esta promoção não está disponível agora.')).toBeOnTheScreen();
    expect(screen.queryByText('Esta promoção terminou.')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver ofertas' }));
    expect(router.replace).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/results' }));
  });

  it('410 com a data de fim já passada: "Esta promoção terminou."', async () => {
    mockPage.mockResolvedValueOnce(page({ endsAt: '2020-01-31T15:00:00Z' })).mockRejectedValue(new ApiError({ kind: 'problem', status: 410, code: 'PROMO_ENDED' }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    const view = await render(
      <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 360, height: 640 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
        <QueryClientProvider client={client}>
          <PromoScreen />
        </QueryClientProvider>
      </SafeAreaProvider>,
    );
    expect(await screen.findByText('Semana de ofertas')).toBeOnTheScreen();
    await act(() => client.refetchQueries({ queryKey: ['promo-page', 'pp1'] }));
    expect(await screen.findByText('Esta promoção terminou.')).toBeOnTheScreen();
    await view.unmount();
    client.clear();
  });

  it('erro com "Tentar de novo"; página sem itens mostra "Sem itens disponíveis agora."', async () => {
    mockPage.mockRejectedValueOnce(new ApiError({ kind: 'server', status: 500, code: 'HTTP_500' })).mockResolvedValue(page({ items: [], endsAt: null }));
    await renderScreen(<PromoScreen />);
    expect(await screen.findByTestId('promo.error')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByText('Sem itens disponíveis agora.')).toBeOnTheScreen();
    expect(screen.queryByTestId('promo.ends')).toBeNull();
    expect(screen.queryByText('Esta promoção terminou.')).toBeNull();
  });
});
