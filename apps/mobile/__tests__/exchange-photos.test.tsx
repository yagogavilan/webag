import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { configureApiClient } from '@webag/shared';
import * as ImagePicker from 'expo-image-picker';
import NewExchangeScreen from '../app/(customer)/exchange/new';
import { ApiError } from '../src/api/problem';
import { sessionStore } from '../src/api/session';
import { exchangeFixture, orderFixture } from '../src/test/orders-fixtures';
import { renderScreen } from '../src/test/render';

const expoRouter = jest.requireMock('expo-router') as { useLocalSearchParams: jest.Mock };
const ORDER_ID = '11111111-1111-4111-8111-111111111111';

const mockOptions = jest.fn();
const mockPlace = jest.fn();
const mockUpload = jest.fn();
jest.mock('../src/api/exchanges-api', () => ({
  fetchExchangeOptions: (...a: unknown[]) => mockOptions(...a),
  placeExchange: (...a: unknown[]) => mockPlace(...a),
  uploadExchangePhoto: (...a: unknown[]) => mockUpload(...a),
}));
const mockOrder = jest.fn();
jest.mock('../src/api/orders-api', () => ({ fetchOrder: (...a: unknown[]) => mockOrder(...a) }));

const options = {
  orderId: ORDER_ID,
  deliveredAt: '2026-11-18T12:00:00Z',
  pickupAvailable: true,
  items: [{ orderItemId: 'oi1', name: 'Camiseta', attributes: { Tamanho: 'M' }, quantity: 1, openExchange: null, options: [{ type: 'defect', eligible: true, deadline: '2026-12-18T12:00:00Z' }], variants: [] }],
};

const gallery = ImagePicker.launchImageLibraryAsync as jest.Mock;
const picked = (name: string) => ({ canceled: false, assets: [{ uri: `file:///${name}.jpg`, mimeType: 'image/jpeg', fileSize: 1000 }] });

/** Envio que o teste termina quando quiser. */
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function openDefect() {
  await renderScreen(<NewExchangeScreen />);
  await fireEvent.press(await screen.findByTestId('exchange.reason-defect'));
}

async function addPhoto(name: string) {
  gallery.mockResolvedValueOnce(picked(name));
  await fireEvent.press(screen.getByTestId('exchange.photo-gallery'));
}

async function submittedPhotoIds() {
  await fireEvent.press(screen.getByTestId('exchange.submit'));
  await waitFor(() => expect(mockPlace).toHaveBeenCalledTimes(1));
  return (mockPlace.mock.calls[0]?.[1] as { photoIds: string[] }).photoIds;
}

beforeEach(async () => {
  jest.clearAllMocks();
  configureApiClient({ baseUrl: 'https://api.test' });
  expoRouter.useLocalSearchParams.mockReturnValue({ orderId: ORDER_ID });
  mockOptions.mockResolvedValue(options);
  mockOrder.mockResolvedValue(orderFixture({ status: 'delivered' }));
  mockPlace.mockResolvedValue(exchangeFixture());
  await sessionStore.clear();
  await sessionStore.setSession({ accessToken: 'a', refreshToken: 'r'.repeat(40), accessExpiresAt: Date.now() + 900_000, user: { id: 'u1', name: 'Maria', email: 'm@x.com', emailVerified: true } });
});

describe('BUG-068: envios de foto sobrepostos', () => {
  it.each([
    ['na ordem em que saíram', [0, 1]],
    ['na ordem contrária', [1, 0]],
  ])('2 envios que terminam %s: as 2 fotos ficam e o pedido é enviado', async (_, order) => {
    const uploads = [deferred<string>(), deferred<string>()];
    mockUpload.mockReturnValueOnce(uploads[0]!.promise).mockReturnValueOnce(uploads[1]!.promise);
    await openDefect();
    await addPhoto('a');
    await addPhoto('b');
    for (const i of order) await act(async () => uploads[i]!.resolve(`up${i + 1}`));
    expect(screen.getByTestId('exchange.photo-1-remove')).toBeOnTheScreen();
    expect(screen.getByTestId('exchange.photo-2-remove')).toBeOnTheScreen();
    expect(await submittedPhotoIds()).toEqual(['up1', 'up2']);
  });

  it('o 1º envio termina com o seletor ainda aberto para a 2ª foto: a 1ª não volta a "enviando"', async () => {
    const first = deferred<string>();
    const choosing = deferred<unknown>();
    mockUpload.mockReturnValueOnce(first.promise).mockResolvedValueOnce('up2');
    await openDefect();
    await addPhoto('a');
    gallery.mockReturnValueOnce(choosing.promise);
    await fireEvent.press(screen.getByTestId('exchange.photo-gallery'));
    await act(async () => first.resolve('up1'));
    await act(async () => choosing.resolve(picked('b')));
    expect(await submittedPhotoIds()).toEqual(['up1', 'up2']);
  });

  it('foto removida durante o envio não volta quando outro envio termina', async () => {
    const uploads = [deferred<string>(), deferred<string>()];
    mockUpload.mockReturnValueOnce(uploads[0]!.promise).mockReturnValueOnce(uploads[1]!.promise);
    await openDefect();
    await addPhoto('a');
    await addPhoto('b');
    await fireEvent.press(screen.getByTestId('exchange.photo-1-remove'));
    await act(async () => uploads[1]!.resolve('up2'));
    await act(async () => uploads[0]!.resolve('up1'));
    expect(screen.queryByTestId('exchange.photo-2-remove')).toBeNull();
    expect(await submittedPhotoIds()).toEqual(['up2']);
  });

  it('tentar de novo numa foto enquanto outra ainda envia: as 2 chegam ao pedido', async () => {
    const second = deferred<string>();
    mockUpload.mockRejectedValueOnce(new Error('upload_failed')).mockReturnValueOnce(second.promise).mockResolvedValueOnce('up1');
    await openDefect();
    await addPhoto('a');
    await addPhoto('b');
    await fireEvent.press(await screen.findByText('Foto 1 não enviou. Tentar de novo.'));
    await act(async () => second.resolve('up2'));
    expect(await submittedPhotoIds()).toEqual(['up1', 'up2']);
  });
});

describe('foto recusada pelo servidor', () => {
  it('diz para trocar a foto, não oferece reenviar o mesmo arquivo e não vai no pedido', async () => {
    mockUpload.mockRejectedValueOnce(new ApiError({ kind: 'problem', status: 422, code: 'UPLOAD_REJECTED' }));
    await openDefect();
    await addPhoto('a');
    expect(await screen.findByTestId('exchange.photo-1-rejected')).toHaveTextContent('A foto 1 não foi aceita. Remova essa foto e escolha outra.');
    expect(screen.queryByText(/Tentar de novo/)).toBeNull();
    await fireEvent.press(screen.getByTestId('exchange.submit'));
    expect(await screen.findByTestId('exchange.section-error')).toBeOnTheScreen();
    expect(mockPlace).not.toHaveBeenCalled();
  });
});

describe('uploadExchangePhoto: só vale com o asset `ready`', () => {
  const { uploadExchangePhoto } = jest.requireActual<typeof import('../src/api/exchanges-api')>('../src/api/exchanges-api');
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const answer = (status: string) => {
    globalThis.fetch = jest
      .fn()
      .mockResolvedValueOnce(json(201, { id: 'up1', upload: { url: 'https://storage.test/b', fields: { key: 'k' }, expiresAt: '2026-12-26T12:00:00Z' } }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(json(200, { id: 'up1', purpose: 'exchange_photo', status })) as unknown as typeof fetch;
    return uploadExchangePhoto({ uri: 'file:///a.jpg', mimeType: 'image/jpeg', sizeBytes: 1000 });
  };

  it('`ready` devolve o id', async () => {
    await expect(answer('ready')).resolves.toBe('up1');
  });

  it.each([
    ['rejected', 'UPLOAD_REJECTED'],
    ['pending', 'UPLOAD_NOT_READY'],
  ])('200 com `%s` é falha (%s)', async (status, code) => {
    await expect(answer(status)).rejects.toMatchObject({ code });
  });
});
