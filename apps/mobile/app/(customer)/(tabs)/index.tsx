import { FlashList, type FlashListRef } from '@shopify/flash-list';
import type { Banner, Category, StoreCard } from '@webag/shared';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { Button } from '../../../src/components/Button';
import { MagnifyingGlass, MapPin, Storefront } from '../../../src/components/icons';
import { Money } from '../../../src/components/Money';
import { Pressy } from '../../../src/motion';
import { Screen } from '../../../src/components/Screen';
import { SectionHeader } from '../../../src/components/SectionHeader';
import { Skeleton } from '../../../src/components/Skeleton';
import { EmptyState, ErrorState } from '../../../src/components/StateViews';
import { Text } from '../../../src/components/Text';
import { useCurrentAddress } from '../../../src/features/address/store';
import { addressLine } from '../../../src/features/address/types';
import { EmailVerifyBanner } from '../../../src/features/auth/EmailVerifyBanner';
import { BannerCarousel } from '../../../src/features/catalog/BannerCarousel';
import { CategoryGrid } from '../../../src/features/catalog/CategoryGrid';
import { HomeSkeleton } from '../../../src/features/catalog/HomeSkeleton';
import { fromProductCard, ProductTile, type ProductTileData } from '../../../src/features/catalog/ProductTile';
import { modeStore, useBannersQuery, useCategoriesQuery, useCategoryNames, useDeliveryPoint, useHasRatedStores, useHomeQuery, usePrefetchCatalog } from '../../../src/features/catalog/queries';
import { StoreCoverCard } from '../../../src/features/catalog/StoreCoverCard';
import { StoreRow } from '../../../src/features/catalog/StoreRow';
import { HomeHero } from '../../../src/features/catalog/HomeHero';
import { OfferBento } from '../../../src/features/catalog/OfferBento';
import { productFallback } from '../../../src/features/catalog/image';
import { MiniBag } from '../../../src/features/cart/MiniBag';
import { HomeShortcuts, type Shortcut } from '../../../src/features/home/HomeShortcuts';
import { t } from '../../../src/i18n';
import { RemoteImage } from '../../../src/components/RemoteImage';
import { haptic } from '../../../src/lib/haptics';
import { useOnline } from '../../../src/lib/useOnline';
import { theme } from '../../../src/theme';

type Row =
  | { type: 'banners-loading' }
  | { type: 'banners'; banners: Banner[] }
  | { type: 'categories'; categories: Category[] }
  | { type: 'shortcuts' }
  | { type: 'title'; id: string; title: string; action?: 'stores' }
  | { type: 'store'; store: StoreCard }
  | { type: 'offers'; products: ProductTileData[] }
  | { type: 'bestsellers'; products: ProductTileData[] }
  | { type: 'new-stores'; stores: StoreCard[] }
  | { type: 'error'; id: 'banners' | 'categories' | 'home' }
  | { type: 'empty' }
  | { type: 'pickup-empty' };

const OFFER_TILE = 140;

/** Chave estável por linha (não por posição): seções que chegam depois não remontam as que já estão na tela. */
const rowKey = (row: Row): string => (row.type === 'title' || row.type === 'error' ? `${row.type}-${row.id}` : row.type === 'store' ? `store-${row.store.id}` : row.type);

/** Abertas primeiro, fechadas depois (onda-3 D5 bloco 6); a ordem por distância da API se mantém dentro de cada grupo. */
const openFirst = (stores: readonly StoreCard[]): StoreCard[] => [...stores.filter((s) => s.open), ...stores.filter((s) => !s.open)];

/**
 * D5. Início (WB-005, 011, 012, 036, 407, 408, 410): banners, categorias, atalhos, lojas perto, ofertas, mais vendidos e lojas
 * novas. Sem login. Seção sem itens não aparece; seção que falhou tem "Tentar de novo" e as outras seguem.
 */
export default function CustomerHome() {
  const router = useRouter();
  const navigation = useNavigation();
  const online = useOnline();
  const address = useCurrentAddress();
  const point = useDeliveryPoint();
  const mode = modeStore.useValue();
  const insets = useSafeAreaInsets();
  const home = useHomeQuery(point, mode);
  const prefetch = usePrefetchCatalog();
  const categories = useCategoriesQuery();
  const banners = useBannersQuery();
  const { names } = useCategoryNames();
  const list = useRef<FlashListRef<Row>>(null);
  const [refreshing, setRefreshing] = useState(false);
  const { width: screenWidth } = useWindowDimensions();
  const pickup = mode === 'pickup';
  const hasRated = useHasRatedStores(point);
  const [collapsed, setCollapsed] = useState(false);
  const [focused, setFocused] = useState(true);

  // A troca automática dos banners para quando a Início não está na tela
  useEffect(() => {
    const nav = navigation as unknown as { addListener: (e: string, cb: () => void) => () => void };
    const offFocus = nav.addListener('focus', () => setFocused(true));
    const offBlur = nav.addListener('blur', () => setFocused(false));
    return () => {
      offFocus();
      offBlur();
    };
  }, [navigation]);

  // Barra de status clara sobre a faixa roxa enquanto o Início está em foco
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle('light');
      return () => setStatusBarStyle('dark');
    }, []),
  );

  // Toque na aba ativa volta ao topo (onda-3 D5 Interações)
  useEffect(() => {
    const unsubscribe = (navigation as unknown as { addListener: (e: string, cb: () => void) => () => void }).addListener('tabPress', () => {
      if (navigation.isFocused()) void list.current?.scrollToOffset({ offset: 0, animated: true });
    });
    return unsubscribe;
  }, [navigation]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    void haptic('light');
    await Promise.allSettled([home.refetch(), categories.refetch(), banners.refetch()]);
    setRefreshing(false);
  }, [home, categories, banners]);

  const approximate = point?.approximate ?? true;
  const data = home.data;

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    if (banners.isError && !banners.data) out.push({ type: 'error', id: 'banners' });
    else if (!banners.data) out.push({ type: 'banners-loading' });
    else if (banners.data.data.length > 0) out.push({ type: 'banners', banners: banners.data.data });
    const available = data ? new Set(data.availableCategoryIds) : null;
    if (categories.isError && !categories.data) out.push({ type: 'error', id: 'categories' });
    else if (categories.data) {
      const roots = categories.data.data.filter((c) => c.active !== false && (!available || available.has(c.id) || c.children.some((k) => available.has(k.id))));
      // Categoria sem loja visível não aparece; sem nenhuma, a grade some sem espaço vazio (WB-407 C4)
      if (roots.length > 0) out.push({ type: 'categories', categories: roots });
    }
    if (data && !data.empty) out.push({ type: 'shortcuts' });
    if (home.isError && !data) {
      out.push({ type: 'error', id: 'home' });
      return out;
    }
    if (!data) return out;
    if (data.empty || data.nearbyStores.length === 0) {
      if (pickup) out.push({ type: 'pickup-empty' });
      else if (data.empty) out.push({ type: 'empty' });
    }
    if (data.nearbyStores.length > 0) {
      out.push({ type: 'title', id: 'nearby', title: t('home.nearbyStores'), action: 'stores' });
      openFirst(data.nearbyStores).forEach((store) => out.push({ type: 'store', store }));
    }
    if (!pickup) {
      if (data.offers.length > 0) {
        out.push({ type: 'offers', products: data.offers.map(fromProductCard) });
      }
      if (data.bestSellers.length > 0) {
        out.push({ type: 'title', id: 'best', title: t('home.bestSellers') });
        out.push({ type: 'bestsellers', products: data.bestSellers.map(fromProductCard) });
      }
      if (data.newStores.length > 0) {
        out.push({ type: 'title', id: 'new', title: t('home.newStores') });
        out.push({ type: 'new-stores', stores: data.newStores });
      }
    }
    return out;
  }, [banners.data, banners.isError, categories.data, categories.isError, data, home.isError, pickup]);

  // Também no fim do gesto: com o limite de eventos, a última posição pode não chegar por `onScroll` e o carrossel ficaria parado no topo
  const syncCollapsed = (e: NativeSyntheticEvent<NativeScrollEvent>) => setCollapsed(e.nativeEvent.contentOffset.y > COLLAPSE_AT);

  const openShortcut = (shortcut: Shortcut) => {
    if (shortcut === 'favorites') router.push('/favorites' as never);
    else if (shortcut === 'filters') router.push({ pathname: '/results', params: { sheet: 'filters', title: t('results.allProducts') } });
    else if (shortcut === 'discounts') router.push({ pathname: '/results', params: { promo: '1', sort: 'discount', title: t('results.discountsTitle') } });
    else if (shortcut === 'price') router.push({ pathname: '/results', params: { sort: 'price_asc', title: t('results.allProducts') } });
    else router.push({ pathname: '/results', params: { tab: 'stores', sort: 'rating', title: t('results.allStores') } });
  };

  const openBanner = (banner: Banner) => {
    const { type, id, code } = banner.destination;
    // Link só abre tela: nunca executa ação (SEC-126). Cupom abre a sacola com o código para o cliente aplicar.
    if (type === 'store' && id) router.push(`/store/${id}`);
    else if (type === 'product' && id) router.push(`/product/${id}`);
    else if (type === 'promo' && id) router.push(`/promo/${id}` as never);
    else if (type === 'category' && id) router.push({ pathname: '/results', params: { categoryId: id, title: names.get(id) ?? banner.title } });
    else if (type === 'coupon') router.push({ pathname: '/cart', params: code ? { coupon: code } : {} });
  };

  const openStore = (id: string) => router.push(`/store/${id}`);
  const openProduct = (id: string) => router.push(`/product/${id}`);
  const seeAllStores = () => router.push({ pathname: '/results', params: { tab: 'stores', title: t('results.allStores') } });
  const modeA11y = pickup ? t('home.pickupAt') : t('home.deliverTo');

  // Cabeçalho v3 (direcao-v3.md §5 Início): bloco roxo com corte diagonal, endereço noite, título de cartaz e busca noite.
  const hero = (
    <HomeHero
      addressLabel={address ? addressLine(address) : null}
      modeLabel={modeA11y}
      pickup={pickup}
      onAddress={() => router.push('/addresses')}
      onSearch={() => router.push('/search')}
      topInset={insets.top}
    />
  );

  const top = (
    <View style={styles.top}>
      <EmailVerifyBanner />
    </View>
  );

  const retry = () => {
    void home.refetch();
    void categories.refetch();
    void banners.refetch();
  };

  const renderRow = ({ item }: { item: Row }) => {
    switch (item.type) {
      case 'banners-loading':
        return (
          <View style={styles.bannerSkeleton} testID="home.banners-skeleton">
            <Skeleton height={Math.floor((Math.min(screenWidth, 720) - theme.space[5] * 2) / 2)} radius={theme.radius.lg} />
          </View>
        );
      case 'banners':
        return (
          <View style={styles.block}>
            <BannerCarousel banners={item.banners} onOpen={openBanner} visible={focused && !collapsed} />
          </View>
        );
      case 'categories':
        return (
          <View style={styles.categories}>
            <CategoryGrid categories={item.categories} onOpen={(c) => router.push({ pathname: '/results', params: { categoryId: c.id, title: c.name } })} />
          </View>
        );
      case 'shortcuts':
        return <HomeShortcuts onPress={openShortcut} showRating={hasRated} />;
      case 'title':
        return (
          <View style={[styles.padX, styles.titleRow]}>
            <SectionHeader
              {...(item.action ? { actionLabel: t('home.storesAll'), onAction: seeAllStores, actionTestID: 'home.stores-all' } : {})}
              title={item.title}
            />
          </View>
        );
      case 'store':
        return (
          <View style={styles.padX}>
            <StoreRow
              approximate={approximate}
              categoryName={item.store.mainCategoryId ? names.get(item.store.mainCategoryId) : undefined}
              onPress={() => openStore(item.store.id)}
              onPressIn={() => prefetch.store(item.store.id)}
              pickup={pickup}
              store={item.store}
              testID={`home.store-${item.store.id}`}
            />
          </View>
        );
      case 'offers':
        return (
          <View style={styles.band} testID="home.offers">
            <Text accessibilityRole="header" style={styles.bandTitle} variant="display">
              {t('home.offers')}
            </Text>
            <Text style={styles.bandSub} variant="body">
              {t('home.offersSub')}
            </Text>
            {item.products.length <= 3 ? (
              <OfferBento onOpen={openProduct} products={item.products} />
            ) : (
              <>
                <OfferBento onOpen={openProduct} products={item.products.slice(0, 3)} />
                <FlatList
                  contentContainerStyle={[styles.padX, styles.bandMore]}
                  data={item.products.slice(3)}
                  horizontal
                  ItemSeparatorComponent={Gap}
                  keyExtractor={(p) => p.id}
                  renderItem={({ item: p }) => <ProductTile onPress={() => openProduct(p.id)} onPressIn={() => prefetch.product(p.id)} product={p} testID={`home.offer-${p.id}`} tone="ink" width={OFFER_TILE} />}
                  showsHorizontalScrollIndicator={false}
                />
              </>
            )}
          </View>
        );
      case 'bestsellers':
        return (
          <View style={[styles.padX, styles.bestList]}>
            {item.products.slice(0, 5).map((p, i) => (
              <Pressy
                accessibilityLabel={`${i + 1}, ${p.name}`}
                accessibilityRole="button"
                key={p.id}
                onPress={() => openProduct(p.id)}
                style={styles.best}
                testID={`home.bestseller-${p.id}`}
              >
                <Text allowFontScaling={false} style={styles.bestNumber} variant="numeralXl">
                  {i + 1}
                </Text>
                <RemoteImage fallback={productFallback(p.name)} height={theme.size.thumb} radius={theme.radius.lg} urls={p.urls} width={theme.size.thumb} />
                <View style={styles.bestInfo}>
                  <Text numberOfLines={2} variant="bodyStrong">
                    {p.name}
                  </Text>
                  {p.storeName ? (
                    <Text color="secondary" numberOfLines={1} variant="caption">
                      {p.storeName}
                    </Text>
                  ) : null}
                  {p.priceCents !== null ? <Money cents={p.priceCents} size="sm" /> : null}
                </View>
              </Pressy>
            ))}
          </View>
        );
      case 'new-stores': {
        const cardWidth = Math.min(screenWidth, 720) - theme.layout.screenPaddingX * 2 - theme.space[8];
        return (
          <FlatList
            contentContainerStyle={styles.padX}
            data={item.stores}
            horizontal
            ItemSeparatorComponent={Gap}
            keyExtractor={(s) => s.id}
            renderItem={({ item: s }) => (
              <StoreCoverCard
                categoryName={s.mainCategoryId ? names.get(s.mainCategoryId) : undefined}
                onPress={() => openStore(s.id)}
                store={s}
                testID={`home.new-store-${s.id}`}
                width={cardWidth}
              />
            )}
            showsHorizontalScrollIndicator={false}
          />
        );
      }
      case 'error':
        return (
          <View style={[styles.padX, styles.sectionError]} testID={`home.section-error-${item.id}`}>
            <Text color="secondary" style={styles.sectionErrorText}>
              {item.id === 'banners' ? t('home.bannersError') : t('home.sectionError')}
            </Text>
            <Button label={t('home.sectionRetry')} onPress={item.id === 'banners' ? () => void banners.refetch() : item.id === 'categories' ? () => void categories.refetch() : retry} variant="text" />
          </View>
        );
      case 'empty':
        return (
          <EmptyState
            actionLabel={t('location.changeAddress')}
            icon={Storefront}
            onAction={() => router.push('/addresses')}
            testID="home.empty"
            text={t('home.emptyText')}
            title={t('home.emptyTitle')}
          />
        );
      case 'pickup-empty':
        return (
          <EmptyState
            actionLabel={t('home.pickupEmptyAction')}
            icon={Storefront}
            onAction={() => void modeStore.set('delivery')}
            testID="home.pickup-empty"
            text={t('home.pickupEmptyText')}
            title={t('home.pickupEmptyTitle')}
          />
        );
    }
  };

  const allFailed = home.isError && !home.data && categories.isError && !categories.data && banners.isError && !banners.data;
  const loading = point !== null && home.isLoading && !data;
  const listHeader = (
    <View>
      {hero}
      {top}
    </View>
  );

  let body;
  if (point === null || allFailed || loading) {
    let inner;
    if (point === null) {
      inner = (
        <EmptyState
          actionLabel={t('home.noPointAction')}
          onAction={() => router.push('/address/form')}
          testID="home.no-point"
          text={t('home.noPointText')}
          title={t('home.noPointTitle')}
        />
      );
    } else if (allFailed) {
      inner = !online ? (
        <ErrorState offline onRetry={retry} retryLabel={t('common.tryAgain')} testID="home.error" text={t('states.offlineText')} title={t('states.offlineTitle')} />
      ) : (
        <ErrorState onRetry={retry} retryLabel={t('common.tryAgain')} testID="home.error" text={t('states.errorText')} title={t('states.errorTitle')} />
      );
    } else {
      inner = <HomeSkeleton />;
    }
    body = (
      <ScrollView showsVerticalScrollIndicator={false}>
        {listHeader}
        {inner}
      </ScrollView>
    );
  } else {
    body = (
      <FlashList
        ListHeaderComponent={listHeader}
        data={rows}
        extraData={`${focused}-${collapsed}-${hasRated}`}
        getItemType={(row) => row.type}
        keyExtractor={rowKey}
        onRefresh={() => void refresh()}
        onMomentumScrollEnd={syncCollapsed}
        onScroll={syncCollapsed}
        onScrollEndDrag={syncCollapsed}
        ref={list}
        refreshing={refreshing}
        renderItem={renderRow}
        scrollEventThrottle={64}
        showsVerticalScrollIndicator={false}
        testID="home.list"
        contentContainerStyle={styles.listContent}
      />
    );
  }

  return (
    <Screen bottomInset={false} edgeToEdgeTop padded={false} scroll={false} testID="home.screen">
      <View style={styles.flex}>
        {body}
        {collapsed ? (
          <View style={[styles.compact, { paddingTop: insets.top + theme.space[2] }]} testID="home.compact">
            <Pressable accessibilityLabel={`${modeA11y} ${address ? addressLine(address) : ''}`} accessibilityRole="button" onPress={() => router.push('/addresses')} style={styles.compactAddress}>
              <MapPin color={theme.color.accent.base} size={20} weight="duotone" />
              <Text numberOfLines={1} style={styles.compactText} variant="bodyStrong">
                {address ? addressLine(address) : t('home.pickAddress')}
              </Text>
            </Pressable>
            <Pressable accessibilityLabel={t('home.searchPlaceholder')} accessibilityRole="search" onPress={() => router.push('/search')} style={styles.compactSearch}>
              <MagnifyingGlass color={theme.color.neutral[0]} size={22} weight="duotone" duo={theme.color.accent.base} />
            </Pressable>
          </View>
        ) : null}
        <MiniBag />
      </View>
    </Screen>
  );
}

const Gap = () => <View style={{ width: theme.space[3] }} />;

const COLLAPSE_AT = 250;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: { gap: theme.space[3], paddingHorizontal: theme.layout.screenPaddingX, paddingTop: theme.space[3] },
  listContent: { paddingBottom: 184 },
  padX: { paddingHorizontal: theme.layout.screenPaddingX },
  block: { paddingTop: theme.space[3] },
  bannerSkeleton: { paddingHorizontal: theme.space[5], paddingTop: theme.space[3], paddingBottom: theme.space[1] },
  categories: { paddingTop: theme.space[2], paddingBottom: theme.space[3] },
  titleRow: { paddingTop: theme.space[4], paddingBottom: theme.space[2] },
  band: { backgroundColor: theme.color.surface.ink, paddingVertical: theme.space[8], marginTop: theme.space[8], gap: theme.space[2] },
  bandTitle: { color: theme.color.neutral[0], paddingHorizontal: theme.layout.screenPaddingX },
  bandSub: { color: theme.color.text.onInkMuted, paddingHorizontal: theme.layout.screenPaddingX, paddingBottom: theme.space[3] },
  bandMore: { paddingTop: theme.space[4] },
  bestList: { gap: theme.space[2] },
  best: { flexDirection: 'row', alignItems: 'center', gap: theme.space[3], minHeight: theme.size.thumb },
  bestNumber: { width: 56, textAlign: 'center', color: theme.color.brand[500] },
  bestInfo: { flex: 1, gap: theme.space[1] },
  sectionError: { paddingVertical: theme.space[3], alignItems: 'flex-start' },
  sectionErrorText: { paddingBottom: theme.space[1] },
  compact: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', gap: theme.space[3], backgroundColor: theme.color.brand[500], paddingHorizontal: theme.layout.screenPaddingX, paddingBottom: theme.space[3] },
  compactAddress: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.color.surface.ink, borderRadius: theme.radius.control, paddingHorizontal: 12 },
  compactText: { color: theme.color.text.onInk, flexShrink: 1 },
  compactSearch: { width: 44, height: 44, borderRadius: theme.radius.control, backgroundColor: theme.color.surface.ink, alignItems: 'center', justifyContent: 'center' },
});
