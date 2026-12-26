import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Network from 'expo-network';
import * as Notifications from 'expo-notifications';
import { Linking } from 'react-native';
import FollowsScreen from '../app/(customer)/follows';
import StoreScreen from '../app/(customer)/store/[id]';
import { ApiError } from '../src/api/problem';
import { sessionStore } from '../src/api/session';
import { cartActions } from '../src/features/cart/store';
import { modeStore } from '../src/features/catalog/queries';
import { seedAddress } from '../src/test/fixtures';
import { renderScreen } from '../src/test/render';

const expoRouter = jest.requireMock('expo-router') as { __router: { push: jest.Mock; replace: jest.Mock }; useLocalSearchParams: jest.Mock };
const router = expoRouter.__router;

jest.mock('../src/api/catalog-api', () => ({
  fetchStore: () => Promise.resolve(jest.requireActual('../src/test/fixtures').browseStore()),
  fetchStoreProducts: () => Promise.resolve({ data: [], nextCursor: null }),
  fetchFavorites: () => Promise.resolve({ data: [], nextCursor: null }),
}));

const mockNotices = jest.fn();
const mockNotice = jest.fn();
const mockState = jest.fn();
const mockPut = jest.fn();
const mockDelete = jest.fn();
const mockFollows = jest.fn();
jest.mock('../src/api/notices-api', () => ({
  fetchStoreNotices: (...a: unknown[]) => mockNotices(...a),
  fetchStoreNotice: (...a: unknown[]) => mockNotice(...a),
  fetchFollowState: (...a: unknown[]) => mockState(...a),
  putFollow: (...a: unknown[]) => mockPut(...a),
  deleteFollow: (...a: unknown[]) => mockDelete(...a),
  fetchFollows: (...a: unknown[]) => mockFollows(...a),
}));

const NOTICE = '22222222-2222-4222-8222-222222222222';
const CONSENT = 'A loja verá seu primeiro nome e seu bairro. Nunca telefone, e-mail ou endereço.';
const state = (following: boolean) => ({ storeId: 's1', following, followedAt: null, consentVersion: '1', consentText: CONSENT });
const notice = (over: Record<string, unknown> = {}) => ({ id: NOTICE, storeId: 's1', text: 'Chegou tênis novo', image: null, publishedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 6 * 86_400_000).toISOString(), ...over });
const permission = (status: 'granted' | 'undetermined' | 'blocked') =>
  ({ granted: status === 'granted', status: status === 'granted' ? 'granted' : status === 'blocked' ? 'denied' : 'undetermined', canAskAgain: status !== 'blocked' }) as never;
const network = (online: boolean) => jest.mocked(Network.useNetworkState).mockReturnValue({ isConnected: online, isInternetReachable: online } as never);

const login = () => sessionStore.setSession({ accessToken: 'a', refreshToken: 'r'.repeat(40), accessExpiresAt: Date.now() + 900_000, user: { id: 'u1', name: 'Maria', email: 'm@x.com', emailVerified: true } });
const sw = () => screen.getByTestId('store.follow-switch');
const toggle = (on: boolean) => fireEvent(sw(), 'valueChange', on);

beforeEach(async () => {
  jest.clearAllMocks();
  network(true);
  jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue(permission('granted'));
  for (const m of [mockNotices, mockNotice, mockState, mockPut, mockDelete, mockFollows]) m.mockReset();
  mockNotices.mockResolvedValue({ data: [], nextCursor: null });
  mockState.mockResolvedValue(state(false));
  mockPut.mockResolvedValue(state(true));
  mockDelete.mockResolvedValue(undefined);
  mockFollows.mockResolvedValue({ data: [], nextCursor: null });
  expoRouter.useLocalSearchParams.mockReturnValue({ id: 's1' });
  await sessionStore.clear();
  await seedAddress('full');
  await cartActions.clear();
  await modeStore.reset();
});

async function openStore(authed = true) {
  if (authed) await login();
  await renderScreen(<StoreScreen />);
  await screen.findByTestId('store.follow');
  if (authed) await waitFor(() => expect(sw().props.disabled).toBe(false));
}

describe('Novidades da loja: ligar e desligar (WB-413)', () => {
  it('desligada por padrão, diz o que a loja verá; ligar registra a versão do texto e confirma', async () => {
    mockState.mockResolvedValueOnce(state(false)).mockResolvedValue(state(true));
    await openStore();
    expect(sw().props.value).toBe(false);
    expect(screen.getByTestId('store.follow-state')).toHaveTextContent(CONSENT);
    await toggle(true);
    await waitFor(() => expect(mockPut).toHaveBeenCalledWith('s1', '1'));
    expect(await screen.findByText('Pronto. Você vai receber as novidades da Casa Bela.')).toBeOnTheScreen();
    expect(sw().props.value).toBe(true);
    expect(screen.queryByTestId('store.follow-push-off')).toBeNull();
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('permissão nunca pedida: explica antes; "Agora não" salva a escolha e avisa que não vai receber', async () => {
    jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue(permission('undetermined'));
    mockState.mockResolvedValueOnce(state(false)).mockResolvedValue(state(true));
    await openStore();
    await toggle(true);
    expect(await screen.findByText('Sem isso, as novidades não chegam.')).toBeOnTheScreen();
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('push-permission.later'));
    expect(await screen.findByText('Avisos desligados no celular. Você não vai receber.')).toBeOnTheScreen();
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('"Ativar avisos" pede a permissão do sistema', async () => {
    jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue(permission('undetermined'));
    mockState.mockResolvedValueOnce(state(false)).mockResolvedValue(state(true));
    await openStore();
    await toggle(true);
    await fireEvent.press(await screen.findByTestId('push-permission.accept'));
    await waitFor(() => expect(Notifications.requestPermissionsAsync).toHaveBeenCalled());
  });

  it('permissão bloqueada: a escolha fica salva e há "Abrir ajustes"', async () => {
    jest.mocked(Notifications.getPermissionsAsync).mockResolvedValue(permission('blocked'));
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    mockState.mockResolvedValue(state(true));
    await openStore();
    expect(await screen.findByTestId('store.follow-push-off')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Abrir ajustes' }));
    expect(open).toHaveBeenCalled();
  });

  it('falha ao salvar: a chave continua desligada e há aviso', async () => {
    mockPut.mockRejectedValue(new ApiError({ kind: 'server', status: 500, code: 'HTTP_500' }));
    await openStore();
    await toggle(true);
    expect(await screen.findByText('Não conseguimos ligar. Tente de novo.')).toBeOnTheScreen();
    expect(sw().props.value).toBe(false);
  });

  it('sem conexão: nada é enviado', async () => {
    network(false);
    await openStore();
    await toggle(true);
    expect(await screen.findByText('Conecte-se para ligar as novidades.')).toBeOnTheScreen();
    expect(mockPut).not.toHaveBeenCalled();
  });

  it('desligar é imediato e o "Desfazer" liga de novo', async () => {
    mockState.mockResolvedValueOnce(state(true)).mockResolvedValue(state(false));
    await openStore();
    await waitFor(() => expect(sw().props.value).toBe(true));
    await toggle(false);
    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith('s1'));
    expect(await screen.findByText('Você não recebe mais avisos da Casa Bela.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(mockPut).toHaveBeenCalledWith('s1', '1'));
  });

  it('"Desfazer" envia a versão do texto já lida, não a que estiver no servidor depois', async () => {
    mockState.mockResolvedValueOnce(state(true)).mockResolvedValue({ ...state(false), consentVersion: '2' });
    await openStore();
    await waitFor(() => expect(sw().props.value).toBe(true));
    await toggle(false);
    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith('s1'));
    await fireEvent.press(await screen.findByRole('button', { name: 'Desfazer' }));
    await waitFor(() => expect(mockPut).toHaveBeenCalledWith('s1', '1'));
    expect(mockPut).not.toHaveBeenCalledWith('s1', '2');
  });

  it('visitante entra, volta e CONFIRMA: a chave não liga sozinha (C6)', async () => {
    await openStore(false);
    await toggle(true);
    expect(router.push).toHaveBeenCalledWith({ pathname: '/login', params: { returnTo: '/store/s1' } });
    expect(mockState).not.toHaveBeenCalled();
    await act(async () => void (await login()));
    expect(await screen.findByText('Receber novidades da Casa Bela?')).toBeOnTheScreen();
    expect(mockPut).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('store.follow-confirm-accept'));
    await waitFor(() => expect(mockPut).toHaveBeenCalledWith('s1', '1'));
  });
});

describe('Novidades na página da loja e pelo push (WB-415, 416)', () => {
  it('mostra a mais recente com "Denunciar" e abre as demais', async () => {
    mockNotices.mockResolvedValue({ data: [notice(), notice({ id: 'n2', text: 'Frete por nossa conta', publishedAt: new Date(Date.now() - 86_400_000).toISOString() })], nextCursor: null });
    await renderScreen(<StoreScreen />);
    expect(await screen.findByText('Chegou tênis novo')).toBeOnTheScreen();
    expect(screen.getByText('Novidade · hoje')).toBeOnTheScreen();
    expect(screen.queryByText('Frete por nossa conta')).toBeNull();
    await fireEvent.press(screen.getByTestId('store.news-all'));
    expect(screen.getByText('Novidade · ontem')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId(`store.news-report-${NOTICE}`));
    expect(await screen.findByText('Denunciar novidade')).toBeOnTheScreen();
  });

  it('sem novidade (ou com erro) o bloco some sem atrapalhar a loja', async () => {
    mockNotices.mockRejectedValue(new Error('x'));
    await renderScreen(<StoreScreen />);
    expect(await screen.findByTestId('store.follow')).toBeOnTheScreen();
    expect(screen.queryByTestId('store.news')).toBeNull();
  });

  it('toque no push abre o aviso na loja', async () => {
    expoRouter.useLocalSearchParams.mockReturnValue({ id: 's1', notice: NOTICE });
    mockNotice.mockResolvedValue(notice());
    await renderScreen(<StoreScreen />);
    expect(await screen.findByTestId('store.pushed-notice')).toBeOnTheScreen();
    expect(await screen.findByText('Chegou tênis novo')).toBeOnTheScreen();
    expect(mockNotice).toHaveBeenCalledWith(NOTICE, expect.anything());
  });

  it('aviso apagado antes do toque: "Aviso removido" (C4)', async () => {
    expoRouter.useLocalSearchParams.mockReturnValue({ id: 's1', notice: NOTICE });
    mockNotice.mockRejectedValue(new ApiError({ kind: 'problem', status: 410, code: 'NOTICE_REMOVED' }));
    await renderScreen(<StoreScreen />);
    expect(await screen.findByTestId('store.notice-removed')).toHaveTextContent('Aviso removido.');
  });

  it('parâmetro que não é um id é ignorado', async () => {
    expoRouter.useLocalSearchParams.mockReturnValue({ id: 's1', notice: 'https://evil.example' });
    await renderScreen(<StoreScreen />);
    await screen.findByTestId('store.follow');
    expect(screen.queryByTestId('store.pushed-notice')).toBeNull();
    expect(mockNotice).not.toHaveBeenCalled();
  });
});

describe('Lojas que eu sigo (WB-413 C4, C5)', () => {
  const followed = { data: [{ storeId: 's1', storeName: 'Casa Bela', logo: { urls: {} }, available: true, followedAt: '2026-12-20T10:00:00Z' }], nextCursor: null };

  it('lista, abre a loja e desliga', async () => {
    await login();
    mockFollows.mockResolvedValueOnce(followed).mockResolvedValue({ data: [], nextCursor: null });
    await renderScreen(<FollowsScreen />);
    await fireEvent.press(await screen.findByTestId('follows.item-s1'));
    expect(router.push).toHaveBeenCalledWith('/store/s1');
    await fireEvent(screen.getByTestId('follows.switch-s1'), 'valueChange', false);
    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith('s1'));
    expect(await screen.findByText('Você não recebe novidades de nenhuma loja.')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Desfazer' })).toBeOnTheScreen();
  });

  it('erro com "Tentar de novo" e visitante convidado a entrar', async () => {
    await login();
    mockFollows.mockRejectedValueOnce(new ApiError({ kind: 'server', status: 500, code: 'HTTP_500' })).mockResolvedValue(followed);
    await renderScreen(<FollowsScreen />);
    expect(await screen.findByTestId('follows.error')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Tentar de novo' }));
    expect(await screen.findByTestId('follows.item-s1')).toBeOnTheScreen();
  });

  it('visitante não chama a API', async () => {
    await renderScreen(<FollowsScreen />);
    expect(screen.getByTestId('follows.login')).toBeOnTheScreen();
    expect(mockFollows).not.toHaveBeenCalled();
  });
});
