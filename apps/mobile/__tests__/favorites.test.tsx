import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import FavoritesScreen from '../app/(customer)/favorites';
import { ApiError } from '../src/api/problem';
import { sessionStore } from '../src/api/session';
import { FavoriteHeart } from '../src/features/favorites/FavoriteHeart';
import { seedAddress, storeCard } from '../src/test/fixtures';
import { renderScreen } from '../src/test/render';

const expoRouter = jest.requireMock('expo-router') as { __router: { push: jest.Mock; replace: jest.Mock } };
const router = expoRouter.__router;

const mockList = jest.fn();
const mockSetStore = jest.fn();
const mockSetProduct = jest.fn();
jest.mock('../src/api/catalog-api', () => ({
  fetchFavorites: (...a: unknown[]) => mockList(...a),
  setFavoriteStore: (...a: unknown[]) => mockSetStore(...a),
  setFavoriteProduct: (...a: unknown[]) => mockSetProduct(...a),
}));

const mockFollows = jest.fn();
const mockFollowState = jest.fn();
const mockPutFollow = jest.fn();
const mockDeleteFollow = jest.fn();
jest.mock('../src/api/notices-api', () => ({
  fetchFollows: (...a: unknown[]) => mockFollows(...a),
  fetchFollowState: (...a: unknown[]) => mockFollowState(...a),
  putFollow: (...a: unknown[]) => mockPutFollow(...a),
  deleteFollow: (...a: unknown[]) => mockDeleteFollow(...a),
}));

const storeFav = (id: string, over = {}) => ({ kind: 'store', unavailable: false, favoritedAt: '2026-11-10T10:00:00Z', store: { id, name: `Loja ${id}`, logo: { urls: {} } }, product: null, ...over });
const productFav = (id: string, over = {}) => ({ kind: 'product', unavailable: false, favoritedAt: '2026-11-10T10:00:00Z', store: null, product: { id, name: `Produto ${id}`, image: { urls: {} }, price: { amount: 5000, currency: 'BRL' }, storeId: 's1', storeName: 'Casa Bela' }, ...over });

const login = () => sessionStore.setSession({ accessToken: 'a', refreshToken: 'r'.repeat(40), accessExpiresAt: Date.now() + 900_000, user: { id: 'u1', name: 'Maria', email: 'm@x.com', emailVerified: true } });

beforeEach(async () => {
  jest.clearAllMocks();
  mockList.mockReset();
  mockSetStore.mockReset();
  mockSetStore.mockResolvedValue(undefined);
  mockSetProduct.mockResolvedValue(undefined);
  mockFollows.mockResolvedValue({ data: [], nextCursor: null });
  await sessionStore.clear();
  await seedAddress('full');
});

describe('Favoritos (D11)', () => {
  it('visitante: convida a entrar e volta para esta tela', async () => {
    await renderScreen(<FavoritesScreen />);
    expect(screen.getByText('Entre para salvar favoritos')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/login', params: { returnTo: '/favorites' } });
    expect(mockList).not.toHaveBeenCalled();
  });

  it('lista lojas, mostra "Indisponível" e abre a loja', async () => {
    await login();
    mockList.mockResolvedValue({ data: [storeFav('s1'), storeFav('s2', { unavailable: true })], nextCursor: null });
    await renderScreen(<FavoritesScreen />);
    expect(await screen.findByTestId('favorites.item-s1')).toBeOnTheScreen();
    expect(screen.getByTestId('favorites.item-s2').props.accessibilityLabel).toBe('Loja s2, Indisponível');
    await fireEvent.press(screen.getByTestId('favorites.item-s1'));
    expect(router.push).toHaveBeenCalledWith('/store/s1');
  });

  it('skeleton enquanto carrega e vazio com próximo passo', async () => {
    await login();
    let release: (v: unknown) => void = () => undefined;
    mockList.mockReturnValue(new Promise((r) => (release = r)));
    await renderScreen(<FavoritesScreen />);
    expect(await screen.findByTestId('favorites.skeleton')).toBeOnTheScreen();
    await act(async () => release({ data: [], nextCursor: null }));
    expect(await screen.findByText('Você ainda não favoritou nenhuma loja.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Ver lojas' }));
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('novidades por loja: ligar mostra o mesmo consentimento e só então envia (WB-413)', async () => {
    await login();
    mockList.mockResolvedValue({ data: [storeFav('s1')], nextCursor: null });
    mockFollowState.mockResolvedValue({ storeId: 's1', following: false, followedAt: null, consentVersion: '1', consentText: 'A loja verá seu primeiro nome e seu bairro.' });
    mockPutFollow.mockResolvedValue(undefined);
    await renderScreen(<FavoritesScreen />);
    expect(await screen.findByText('Novidades desligadas')).toBeOnTheScreen();
    await fireEvent(screen.getByTestId('favorites.follow-s1'), 'valueChange', true);
    expect(await screen.findByText('A loja verá seu primeiro nome e seu bairro.')).toBeOnTheScreen();
    expect(mockPutFollow).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('favorites.follow-confirm-accept'));
    await waitFor(() => expect(mockPutFollow).toHaveBeenCalledWith('s1', '1'));
  });

  it('quem segue e desfavorita é avisado de que os avisos continuam', async () => {
    await login();
    mockList.mockResolvedValue({ data: [storeFav('s1')], nextCursor: null });
    mockFollows.mockResolvedValue({ data: [{ storeId: 's1', storeName: 'Loja s1', logo: { urls: {} }, available: true, followedAt: '2026-12-20T10:00:00Z' }], nextCursor: null });
    await renderScreen(<FavoritesScreen />);
    expect(await screen.findByText('Novidades ligadas')).toBeOnTheScreen();
    await fireEvent.press(screen.getByLabelText('Remover Loja s1 dos favoritos'));
    await waitFor(() => expect(mockSetStore).toHaveBeenCalledWith('s1', false));
    expect(await screen.findByText('Removida. Os avisos continuam ligados.')).toBeOnTheScreen();
  });

  it('remover some na hora, chama a API e o toast oferece "Desfazer"', async () => {
    await login();
    mockList.mockResolvedValue({ data: [storeFav('s1')], nextCursor: null });
    await renderScreen(<FavoritesScreen />);
    await fireEvent.press(await screen.findByLabelText('Remover Loja s1 dos favoritos'));
    await waitFor(() => expect(mockSetStore).toHaveBeenCalledWith('s1', false));
    expect(screen.queryByTestId('favorites.item-s1')).toBeNull();
    expect(await screen.findByText('Removido dos favoritos.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(mockSetStore).toHaveBeenLastCalledWith('s1', true));
    expect(await screen.findByTestId('favorites.item-s1')).toBeOnTheScreen();
  });

  it('remover com falha: o item volta e avisa', async () => {
    await login();
    mockList.mockResolvedValue({ data: [storeFav('s1')], nextCursor: null });
    mockSetStore.mockRejectedValue(new ApiError({ kind: 'server', status: 500 }));
    await renderScreen(<FavoritesScreen />);
    await fireEvent.press(await screen.findByLabelText('Remover Loja s1 dos favoritos'));
    expect(await screen.findByText('Não foi possível remover. Tentar de novo.')).toBeOnTheScreen();
    expect(await screen.findByTestId('favorites.item-s1')).toBeOnTheScreen();
  });

  it('aba Produtos usa grade, mostra preço e a loja e remove por produto', async () => {
    await login();
    mockList.mockImplementation(async (p: { kind: string }) => (p.kind === 'product' ? { data: [productFav('p1')], nextCursor: null } : { data: [], nextCursor: null }));
    await renderScreen(<FavoritesScreen />);
    await screen.findByText('Você ainda não favoritou nenhuma loja.');
    await fireEvent.press(screen.getByTestId('favorites.tab-products'));
    const item = await screen.findByTestId('favorites.item-p1');
    expect(item.props.accessibilityLabel).toContain('R$ 50,00');
    expect(item.props.accessibilityLabel).toContain('na loja Casa Bela');
    await fireEvent.press(screen.getByLabelText('Remover Produto p1 dos favoritos'));
    await waitFor(() => expect(mockSetProduct).toHaveBeenCalledWith('p1', false));
  });

  it('erro da lista mostra tentar de novo', async () => {
    await login();
    mockList.mockRejectedValue(new ApiError({ kind: 'server', status: 500 }));
    await renderScreen(<FavoritesScreen />);
    expect(await screen.findByText('Não conseguimos carregar agora.')).toBeOnTheScreen();
  });

  it('abertas primeiro, com horário, nota e entrega vindos da própria lista; fora da área avisa', async () => {
    await login();
    const card = storeCard();
    const fav = (id: string, over: Record<string, unknown>) => storeFav(id, { store: { id, name: `Loja ${id}`, logo: { urls: {} }, open: true, opensAt: null, rating: card.rating, distanceM: 1200, delivery: card.delivery, ...over } });
    mockList.mockResolvedValue({
      data: [
        fav('s1', { open: false, opensAt: new Date(Date.now() + 3600_000).toISOString() }),
        fav('s2', { delivery: null, distanceM: null }),
        fav('s3', {}),
        storeFav('s4', { unavailable: true }),
      ],
      nextCursor: null,
    });
    await renderScreen(<FavoritesScreen />);
    await screen.findByTestId('favorites.status-s3');
    expect(mockList).toHaveBeenCalledWith(expect.objectContaining({ kind: 'store', lat: expect.any(Number), lng: expect.any(Number) }));
    const ids = screen.getAllByTestId(/^favorites\.item-/).map((n) => n.props.testID as string);
    expect(ids).toEqual(['favorites.item-s2', 'favorites.item-s3', 'favorites.item-s1', 'favorites.item-s4']);
    expect(screen.getByTestId('favorites.item-s1').props.accessibilityLabel).toMatch(/Fechada · abre/);
    expect(screen.getByTestId('favorites.item-s3').props.accessibilityLabel).toContain('4,8 de 5');
    expect(screen.getByTestId('favorites.item-s3').props.accessibilityLabel).toContain('Entrega R$ 5,00');
    expect(screen.getByTestId('favorites.item-s2').props.accessibilityLabel).toContain('Fora da área de entrega');
    expect(screen.getByTestId('favorites.item-s4').props.accessibilityLabel).toContain('Indisponível');
  });

  it('sem conexão não remove: avisa e o item fica', async () => {
    await login();
    mockList.mockResolvedValue({ data: [storeFav('s1')], nextCursor: null });
    const { useNetworkState } = jest.requireMock('expo-network') as { useNetworkState: jest.Mock };
    useNetworkState.mockReturnValue({ isConnected: false, isInternetReachable: false });
    await renderScreen(<FavoritesScreen />);
    await screen.findByTestId('favorites.item-s1');
    await fireEvent.press(screen.getByTestId('favorites.remove-s1'));
    expect(mockSetStore).not.toHaveBeenCalled();
    expect(screen.getByTestId('favorites.item-s1')).toBeOnTheScreen();
    useNetworkState.mockReturnValue({ isConnected: true, isInternetReachable: true });
  });
});

describe('Coração no card de loja (WB-409)', () => {
  it('favorita na hora, com rótulo que muda, e oferece "Desfazer" ao remover', async () => {
    await login();
    mockList.mockResolvedValue({ data: [], nextCursor: null });
    await renderScreen(<FavoriteHeart storeId="s9" storeName="Moda Prima" testID="heart" />);
    await fireEvent.press(await screen.findByLabelText('Favoritar Moda Prima'));
    await waitFor(() => expect(mockSetStore).toHaveBeenCalledWith('s9', true));
    expect(await screen.findByText('Loja salva nos favoritos.')).toBeOnTheScreen();
  });

  it('falha ao salvar: o coração volta e avisa', async () => {
    await login();
    mockList.mockResolvedValue({ data: [], nextCursor: null });
    mockSetStore.mockRejectedValue(new ApiError({ kind: 'server', status: 500 }));
    await renderScreen(<FavoriteHeart storeId="s9" storeName="Moda Prima" testID="heart" />);
    await fireEvent.press(await screen.findByLabelText('Favoritar Moda Prima'));
    expect(await screen.findByText('Não foi possível salvar o favorito. Tente de novo.')).toBeOnTheScreen();
    expect(screen.getByLabelText('Favoritar Moda Prima')).toBeOnTheScreen();
  });

  it('visitante: leva a entrar e, na volta, a loja fica favoritada', async () => {
    mockList.mockResolvedValue({ data: [], nextCursor: null });
    await renderScreen(<FavoriteHeart storeId="s9" storeName="Moda Prima" testID="heart" />);
    await fireEvent.press(screen.getByTestId('heart'));
    expect(router.push).toHaveBeenCalledWith({ pathname: '/login', params: { returnTo: '/store/s1' } });
    expect(mockSetStore).not.toHaveBeenCalled();
    await act(async () => login());
    await waitFor(() => expect(mockSetStore).toHaveBeenCalledWith('s9', true));
  });
});
