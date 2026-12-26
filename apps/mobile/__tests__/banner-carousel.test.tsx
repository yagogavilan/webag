import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';
import { BannerCarousel } from '../src/features/catalog/BannerCarousel';
import { BANNER_INTERVAL_MS, BANNER_RESUME_MS, resetBannerPause } from '../src/features/catalog/banner-autoplay';
import { renderScreen } from '../src/test/render';

const banner = (id: string, over: Record<string, unknown> = {}) =>
  ({ id, title: `Banner ${id}`, image: { urls: {} }, destination: { type: 'store', id: 's1', code: null }, ...over }) as never;
const three = () => [banner('b1'), banner('b2'), banner('b3')];
const current = () => screen.getByTestId('home.banners').props.accessibilityValue.text as string;
const advance = async (ms: number) => act(async () => void jest.advanceTimersByTime(ms));

let reduceMotion: jest.SpyInstance;
beforeEach(() => {
  resetBannerPause();
  jest.useFakeTimers();
  reduceMotion = jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
});
afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('BannerCarousel: desenho', () => {
  it('3 banners: 3 pontos tocáveis (o ativo marcado), sem setas, e o toque no banner abre o destino', async () => {
    const onOpen = jest.fn();
    await renderScreen(<BannerCarousel banners={three()} onOpen={onOpen} />);
    expect(screen.getByTestId('home.banner-dots').children).toHaveLength(3);
    expect(screen.getByTestId('home.banner-dot-active', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByTestId('home.banner-prev')).toBeNull();
    await fireEvent.press(screen.getByTestId('home.banner-dot-3'));
    expect(current()).toBe('Banner 3 de 3');
    await fireEvent.press(screen.getByTestId('home.banner-b1'));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });

  it('leitor de tela: rótulo de cada banner, valor "Banner 1 de 3" e ações Próximo/Anterior', async () => {
    await renderScreen(<BannerCarousel banners={three()} onOpen={jest.fn()} />);
    expect(screen.getByTestId('home.banner-b2').props.accessibilityLabel).toBe('Banner 2 de 3: Banner b2');
    const group = screen.getByTestId('home.banners');
    expect(current()).toBe('Banner 1 de 3');
    expect(group.props.accessibilityActions.map((a: { label: string }) => a.label)).toEqual(['Próximo banner', 'Banner anterior']);
    await fireEvent(group, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(current()).toBe('Banner 2 de 3');
  });

  it('um banner só: sem pontos, sem pausa e sem troca', async () => {
    await renderScreen(<BannerCarousel banners={[banner('b1')]} onOpen={jest.fn()} />);
    expect(screen.queryByTestId('home.banner-dots')).toBeNull();
    expect(screen.queryByTestId('home.banner-pause')).toBeNull();
    await advance(BANNER_INTERVAL_MS * 3);
    expect(current()).toBe('Banner 1 de 1');
  });

  it('destino que o app ainda não conhece não é tocável', async () => {
    const onOpen = jest.fn();
    await renderScreen(<BannerCarousel banners={[banner('b1', { destination: { type: 'campaign', id: null, code: 'top_discounts' } })]} onOpen={onOpen} />);
    await fireEvent.press(screen.getByTestId('home.banner-b1'));
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('banner de página de promoção (`promo`) é tocável; sem id não é', async () => {
    const onOpen = jest.fn();
    await renderScreen(<BannerCarousel banners={[banner('b1', { destination: { type: 'promo', id: 'pp1', code: null } }), banner('b2', { destination: { type: 'promo', id: null, code: null } })]} onOpen={onOpen} />);
    await fireEvent.press(screen.getByTestId('home.banner-b2'));
    expect(onOpen).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('home.banner-b1'));
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 'b1' }));
  });

  it('banner sem arte: desenho do kit com título e botão, nunca caixa vazia', async () => {
    await renderScreen(
      <BannerCarousel
        banners={[banner('b1', { title: 'Tudo para o seu mercado', destination: { type: 'category', id: 'c1', code: null } }), banner('b2', { title: 'Sem destino', destination: { type: 'none', id: null, code: null } })]}
        onOpen={jest.fn()}
      />,
    );
    expect(screen.getAllByTestId('home.banner-art', { includeHiddenElements: true })).toHaveLength(2);
    expect(screen.getByText('Tudo para o seu mercado', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getAllByText(/Ver |Usar /, { includeHiddenElements: true })).toHaveLength(1);
  });
});

describe('BannerCarousel: troca automática (DEC-151)', () => {
  it('troca a cada 5 s e volta ao primeiro depois do último', async () => {
    await renderScreen(<BannerCarousel banners={three()} onOpen={jest.fn()} />);
    await advance(BANNER_INTERVAL_MS - 1);
    expect(current()).toBe('Banner 1 de 3');
    await advance(1);
    expect(current()).toBe('Banner 2 de 3');
    await advance(BANNER_INTERVAL_MS);
    await advance(BANNER_INTERVAL_MS);
    expect(current()).toBe('Banner 1 de 3');
  });

  it('pausa com o dedo na tela e só volta 8 s depois de soltar', async () => {
    await renderScreen(<BannerCarousel banners={three()} onOpen={jest.fn()} />);
    const list = screen.getByTestId('home.banner-list');
    await fireEvent(list, 'touchStart');
    await advance(BANNER_INTERVAL_MS * 3);
    expect(current()).toBe('Banner 1 de 3');
    await fireEvent(list, 'touchEnd');
    await advance(BANNER_RESUME_MS - 1);
    expect(current()).toBe('Banner 1 de 3');
    await advance(1);
    expect(current()).toBe('Banner 2 de 3');
    await advance(BANNER_INTERVAL_MS);
    expect(current()).toBe('Banner 3 de 3');
  });

  it('rolagem vertical que começa no banner cancela o toque (Android) e a troca volta (DEC-161)', async () => {
    await renderScreen(<BannerCarousel banners={three()} onOpen={jest.fn()} />);
    const list = screen.getByTestId('home.banner-list');
    await fireEvent(list, 'touchStart');
    await fireEvent(list, 'touchCancel');
    await advance(BANNER_RESUME_MS);
    expect(current()).toBe('Banner 2 de 3');
  });

  it('"Pausar" para na sessão, mesmo remontando; "Continuar" retoma', async () => {
    const view = await renderScreen(<BannerCarousel banners={three()} onOpen={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Pausar troca automática' }));
    await advance(BANNER_INTERVAL_MS * 3);
    expect(current()).toBe('Banner 1 de 3');
    await view.unmount();
    await renderScreen(<BannerCarousel banners={three()} onOpen={jest.fn()} />);
    await advance(BANNER_INTERVAL_MS * 3);
    expect(current()).toBe('Banner 1 de 3');
    await fireEvent.press(screen.getByRole('button', { name: 'Continuar troca automática' }));
    await advance(BANNER_INTERVAL_MS);
    expect(current()).toBe('Banner 2 de 3');
  });

  it('com "reduzir movimento" não troca sozinho e não mostra o botão de pausa', async () => {
    reduceMotion.mockResolvedValue(true);
    await renderScreen(<BannerCarousel banners={three()} onOpen={jest.fn()} />);
    await advance(BANNER_INTERVAL_MS * 3);
    expect(current()).toBe('Banner 1 de 3');
    expect(screen.queryByTestId('home.banner-pause')).toBeNull();
    expect(screen.getByTestId('home.banner-dot-2')).toBeOnTheScreen();
  });

  it('com leitor de tela, fora da tela ou em segundo plano não troca', async () => {
    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    const view = await renderScreen(<BannerCarousel banners={three()} onOpen={jest.fn()} />);
    await advance(BANNER_INTERVAL_MS * 2);
    expect(current()).toBe('Banner 1 de 3');
    await view.unmount();

    jest.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
    const hidden = await renderScreen(<BannerCarousel banners={three()} onOpen={jest.fn()} visible={false} />);
    await advance(BANNER_INTERVAL_MS * 2);
    expect(current()).toBe('Banner 1 de 3');
    await hidden.unmount();

    const listeners: ((s: AppStateStatus) => void)[] = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
      listeners.push(listener as (s: AppStateStatus) => void);
      return { remove: jest.fn() };
    });
    await renderScreen(<BannerCarousel banners={three()} onOpen={jest.fn()} />);
    await act(async () => listeners.forEach((l) => l('background')));
    await advance(BANNER_INTERVAL_MS * 2);
    expect(current()).toBe('Banner 1 de 3');
    await act(async () => listeners.forEach((l) => l('active')));
    await advance(BANNER_INTERVAL_MS);
    expect(current()).toBe('Banner 2 de 3');
  });
});
