import type { Banner } from '@webag/shared';
import { useCallback, useRef, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Pause, Play } from '../../components/icons';
import { RemoteImage } from '../../components/RemoteImage';
import { t } from '../../i18n';
import { theme } from '../../theme';
import { BannerArt } from './BannerArt';
import { useBannerAutoplay } from './banner-autoplay';

export interface BannerCarouselProps {
  banners: readonly Banner[];
  onOpen: (banner: Banner) => void;
  /** Falso quando a tela perdeu o foco ou o carrossel rolou para fora: a troca automática para. */
  visible?: boolean;
}

const BANNER_MAX_HEIGHT = 280;
/** Recuo lateral: o cartão ocupa a tela menos 40 e o vizinho aparece 12 px (spec v1.2 §1.1). */
const SIDE = theme.space[5];
const SPACING = theme.space[2];

/** Destinos que o app sabe abrir. Um tipo novo do servidor vira banner sem toque até o app aprender. */
const OPENABLE: readonly string[] = ['store', 'product', 'category', 'coupon', 'promo'];
export const canOpenBanner = (banner: Banner): boolean => OPENABLE.includes(banner.destination.type) && (banner.destination.type === 'coupon' || banner.destination.id !== null);

/**
 * Banners 2:1 do admin (DEC-024 a, DEC-151): arrasta um por vez, mostra parte do próximo, pontos tocáveis e troca automática com
 * pausa (ver `banner-autoplay`). Quem não usa gesto navega pelas ações "Próximo banner" e "Banner anterior" do leitor de tela.
 */
export function BannerCarousel({ banners, onOpen, visible = true }: BannerCarouselProps) {
  const { width: screen } = useWindowDimensions();
  const list = useRef<FlatList<Banner>>(null);
  const [current, setCurrent] = useState(0);
  const [touching, setTouching] = useState(false);
  const [touchedAt, setTouchedAt] = useState(0);
  const touches = useRef(0);
  const count = banners.length;
  const index = Math.min(current, Math.max(0, count - 1));
  const available = Math.min(screen, 720) - SIDE * 2;
  const width = Math.min(available, BANNER_MAX_HEIGHT * 2);
  const step = width + SPACING;

  const go = useCallback(
    (next: number) => {
      const clamped = Math.max(0, Math.min(count - 1, next));
      list.current?.scrollToOffset({ offset: clamped * step, animated: true });
      setCurrent(clamped);
    },
    [count, step],
  );
  const advance = useCallback(() => go(index + 1 >= count ? 0 : index + 1), [go, index, count]);
  const autoplay = useBannerAutoplay({ count, index, visible, touching, touchedAt, onAdvance: advance });

  const hold = () => setTouching(true);
  const release = () => {
    setTouching(false);
    touches.current += 1;
    setTouchedAt(touches.current);
  };

  return (
    <View
      accessibilityActions={[
        { name: 'increment', label: t('home.bannerNext') },
        { name: 'decrement', label: t('home.bannerPrev') },
      ]}
      accessibilityLabel={t('home.banners')}
      accessibilityRole="adjustable"
      accessibilityValue={{ text: t('home.bannerOf', { n: index + 1, total: count }) }}
      onAccessibilityAction={(e) => go(index + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
      style={styles.wrap}
      testID="home.banners"
    >
      <FlatList
        contentContainerStyle={styles.list}
        data={banners}
        decelerationRate="fast"
        horizontal
        initialNumToRender={2}
        ItemSeparatorComponent={Gap}
        keyExtractor={(b) => b.id}
        onMomentumScrollEnd={(e) => setCurrent(Math.max(0, Math.min(count - 1, Math.round(e.nativeEvent.contentOffset.x / step))))}
        onScrollBeginDrag={hold}
        onScrollEndDrag={release}
        onTouchCancel={release}
        onTouchEnd={release}
        onTouchStart={hold}
        ref={list}
        renderItem={({ item, index: i }) => (
          <Pressable
            accessibilityLabel={t('home.bannerItemA11y', { n: i + 1, total: count, title: item.title })}
            accessibilityRole={canOpenBanner(item) ? 'button' : 'image'}
            disabled={!canOpenBanner(item)}
            onPress={() => onOpen(item)}
            style={{ width }}
            testID={`home.banner-${item.id}`}
          >
            <RemoteImage
              aspectRatio={2}
              fallback={{ node: <BannerArt banner={item} index={i} width={width} /> }}
              priority={i === 0 ? 'high' : 'low'}
              radius={theme.radius.lg}
              urls={item.image.urls}
              width={width}
            />
          </Pressable>
        )}
        showsHorizontalScrollIndicator={false}
        snapToInterval={step}
        testID="home.banner-list"
        windowSize={3}
      />
      {count > 1 ? (
        <View style={styles.controls}>
          <View style={styles.dots} testID="home.banner-dots">
            {banners.map((b, i) => (
              <Pressable
                accessibilityLabel={t('home.bannerGoTo', { n: i + 1 })}
                accessibilityRole="button"
                accessibilityState={{ selected: i === index }}
                hitSlop={{ top: theme.space[1], bottom: theme.space[1] }}
                key={b.id}
                onPress={() => {
                  release();
                  go(i);
                }}
                style={styles.dotButton}
                testID={`home.banner-dot-${i + 1}`}
              >
                <View style={[styles.dot, i === index && styles.dotOn]} testID={i === index ? 'home.banner-dot-active' : undefined} />
              </Pressable>
            ))}
          </View>
          {autoplay.possible ? (
            <Pressable
              accessibilityLabel={autoplay.paused ? t('home.bannerPlay') : t('home.bannerPause')}
              accessibilityRole="button"
              onPress={autoplay.toggle}
              style={styles.pause}
              testID="home.banner-pause"
            >
              {autoplay.paused ? <Play color={theme.color.text.secondary} size={theme.size.iconSm} /> : <Pause color={theme.color.text.secondary} size={theme.size.iconSm} />}
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const Gap = () => <View style={{ width: SPACING }} />;

const styles = StyleSheet.create({
  wrap: { gap: theme.space[1] },
  list: { paddingHorizontal: SIDE },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: theme.size.controlSm },
  dots: { flexDirection: 'row', alignItems: 'center' },
  dotButton: { width: theme.space[8], minHeight: theme.size.controlSm, alignItems: 'center', justifyContent: 'center' },
  dot: { width: theme.space[2], height: theme.space[2], borderRadius: theme.radius.pill, backgroundColor: theme.color.border.strong },
  dotOn: { width: theme.space[5], backgroundColor: theme.color.action.primary },
  pause: { width: theme.size.touchMin, height: theme.size.controlSm, alignItems: 'center', justifyContent: 'center' },
});
