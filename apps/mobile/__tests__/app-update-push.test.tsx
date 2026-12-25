import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { Linking, Platform, Text } from 'react-native';
import { googleServicesFile } from '../app.config';
import { UpdateGate } from '../src/features/app-update/UpdateGate';
import { enablePush, syncPushRegistration } from '../src/features/notifications/push';
import { renderScreen } from '../src/test/render';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '0.1.0', extra: {} } } }));

const mockVersion = jest.fn();
jest.mock('../src/api/config-api', () => ({ fetchAppVersion: (...a: unknown[]) => mockVersion(...a) }));
const mockRequest = jest.fn();
jest.mock('../src/api/http', () => ({ request: (...a: unknown[]) => mockRequest(...a) }));

const status = (over: Record<string, unknown> = {}) => ({ platform: 'ios', minVersion: null, latestVersion: null, downloadUrl: null, updateRequired: false, updateAvailable: false, ...over });
const app = () => (
  <UpdateGate>
    <Text>conteúdo do app</Text>
  </UpdateGate>
);
const os = Platform.OS;

beforeEach(async () => {
  jest.clearAllMocks();
  mockVersion.mockReset();
  await AsyncStorage.clear();
});
afterEach(() => {
  Platform.OS = os;
});

describe('Atualize o app (WB-406 C5)', () => {
  it('versão atual: o app segue; a consulta leva plataforma e versão', async () => {
    mockVersion.mockResolvedValue(status());
    await renderScreen(app());
    expect(screen.getByText('conteúdo do app')).toBeOnTheScreen();
    await waitFor(() => expect(mockVersion).toHaveBeenCalledWith(Platform.OS, '0.1.0', expect.anything()));
    expect(screen.queryByTestId('update.screen')).toBeNull();
  });

  it('abaixo do mínimo: tela sem saída com o link e o endereço que vai abrir', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    mockVersion.mockResolvedValue(status({ updateRequired: true, minVersion: '0.2.0', downloadUrl: 'https://play.google.com/store/apps/details?id=br.com.webag.app' }));
    await renderScreen(app());
    expect(await screen.findByTestId('update.screen')).toBeOnTheScreen();
    expect(screen.queryByText('conteúdo do app')).toBeNull();
    expect(screen.getByText('Você vai abrir play.google.com.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('update.action'));
    expect(open).toHaveBeenCalledWith('https://play.google.com/store/apps/details?id=br.com.webag.app');
    open.mockRestore();
  });

  it('link que não é https nunca vira botão', async () => {
    mockVersion.mockResolvedValue(status({ updateRequired: true, downloadUrl: 'intent://baixar' }));
    await renderScreen(app());
    expect(await screen.findByText('Peça a versão nova para quem convidou você.')).toBeOnTheScreen();
    expect(screen.queryByTestId('update.action')).toBeNull();
  });

  it('consulta falhou: o app segue; mas uma exigência já recebida continua valendo sem rede', async () => {
    mockVersion.mockRejectedValue(new Error('rede'));
    const first = await renderScreen(app());
    await waitFor(() => expect(mockVersion).toHaveBeenCalled());
    expect(screen.getByText('conteúdo do app')).toBeOnTheScreen();
    await first.unmount();

    await AsyncStorage.setItem('webag.update.v1', JSON.stringify({ version: '0.1.0', downloadUrl: null }));
    await renderScreen(app());
    expect(await screen.findByTestId('update.screen')).toBeOnTheScreen();
  });

  it('exigência gravada por uma versão antiga não trava a nova', async () => {
    await AsyncStorage.setItem('webag.update.v1', JSON.stringify({ version: '0.0.9', downloadUrl: null }));
    mockVersion.mockRejectedValue(new Error('rede'));
    await renderScreen(app());
    await waitFor(() => expect(mockVersion).toHaveBeenCalled());
    expect(screen.queryByTestId('update.screen')).toBeNull();
  });
});

describe('Push no Android', () => {
  const channel = jest.mocked(Notifications.setNotificationChannelAsync);

  it('cria o canal que o servidor usa (`default`) antes de pedir a permissão e registra o aparelho', async () => {
    Platform.OS = 'android';
    await expect(enablePush()).resolves.toBe('granted');
    expect(channel).toHaveBeenCalledWith('default', expect.objectContaining({ importance: 4 }));
    expect(channel.mock.invocationCallOrder[0]).toBeLessThan(jest.mocked(Notifications.requestPermissionsAsync).mock.invocationCallOrder[0] as number);
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('ao entrar numa conta: registra só se a permissão já foi dada, sem abrir diálogo', async () => {
    Platform.OS = 'android';
    await syncPushRegistration();
    expect(mockRequest).not.toHaveBeenCalled();
    jest.mocked(Notifications.getPermissionsAsync).mockResolvedValueOnce({ granted: true, status: 'granted', canAskAgain: true } as never);
    await syncPushRegistration();
    expect(mockRequest).toHaveBeenCalledTimes(1);
    expect(Notifications.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('FCM: usa a variável de arquivo do EAS ou o arquivo local; sem nenhum, fica sem configuração', () => {
    expect(googleServicesFile({ GOOGLE_SERVICES_JSON: '/tmp/gs.json' }, () => false)).toBe('/tmp/gs.json');
    expect(googleServicesFile({}, () => true)).toBe('./google-services.json');
    expect(googleServicesFile({}, () => false)).toBeUndefined();
  });
});
