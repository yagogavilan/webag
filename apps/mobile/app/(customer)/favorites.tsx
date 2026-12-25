import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import type { Favorite, StoreCard } from '@webag/shared';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { fetchFavorites, fetchSearchStores } from '../../src/api/catalog-api';
import { useSession } from '../../src/api/session';
import { Button } from '../../src/components/Button';
import { Header } from '../../src/components/Header';
import { Heart } from '../../src/components/icons';
import { IconButton } from '../../src/components/IconButton';
import { Screen } from '../../src/components/Screen';
import { Segmented } from '../../src/components/Segmented';
import { Skeleton } from '../../src/components/Skeleton';
import { EmptyState, ErrorState } from '../../src/components/StateViews';
import { useToast } from '../../src/components/Toast';
import { ProductTile } from '../../src/features/catalog/ProductTile';
import { useDeliveryPoint } from '../../src/features/catalog/queries';
import { FavoriteStoreRow } from '../../src/features/favorites/FavoriteStoreRow';
import { FollowLine } from '../../src/features/notices/FollowLine';
import { useFollowedIds } from '../../src/features/notices/hooks';
import { usePushPermission } from '../../src/features/notices/usePushPermission';
import { useSetFavorite, type FavoriteKind } from '../../src/features/favorites/hooks';
import { t } from '../../src/i18n';
import { useOnline } from '../../src/lib/useOnline';
import { theme } from '../../src/theme';

const GAP = theme.space[3];

/** D11. Favoritos (WB-019): lojas e produtos salvos. Remover é imediato, com "Desfazer"; indisponível permanece até remover. */
export default function FavoritesScreen() {
  const router = useRouter();
  const toast = useToast();
  const online = useOnline();
  const session = useSession();
  const { width } = useWindowDimensions();
  const [kind, setKind] = useState<FavoriteKind>('store');
  const [hidden, setHidden] = useState<ReadonlySet<string>>(new Set());
  const mutation = useSetFavorite();
  const authed = session.status === 'authenticated';
  const point = useDeliveryPoint();
  const followed = useFollowedIds(kind === 'store');
  const push = usePushPermission(authed && (followed.data?.size ?? 0) > 0);

  // Aberta/fechada, nota e entrega não vêm na lista de favoritos: cruzamos com as lojas que alcançam o endereço atual
  const nearby = useQuery({
    queryKey: ['favorites', 'nearby', point?.lat ?? null, point?.lng ?? null],
    queryFn: ({ signal }) => fetchSearchStores({ lat: point?.lat ?? 0, lng: point?.lng ?? 0, limit: 50 }, signal),
    enabled: authed && point !== null && kind === 'store',
    staleTime: 60_000,
  });
  const cards = useMemo(() => new Map<string, StoreCard>((nearby.data?.data ?? []).map((s) => [s.id, s])), [nearby.data]);

  const query = useInfiniteQuery({
    queryKey: ['favorites', 'list', kind],
    queryFn: ({ pageParam }) => fetchFavorites({ kind, limit: 20, ...(pageParam ? { cursor: pageParam } : {}) }),
    initialPageParam: '' as string,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: authed,
    staleTime: 60_000,
  });

  const items = useMemo(() => {
    const visible = (query.data?.pages.flatMap((p) => p.data) ?? []).filter((f) => {
      const id = f.kind === 'store' ? f.store?.id : f.product?.id;
      return id !== undefined && !hidden.has(`${f.kind}:${id}`);
    });
    if (kind !== 'store') return visible;
    // Abertas primeiro, depois fechadas, sem informação e, por último, as indisponíveis (a ordem da API se mantém em cada grupo)
    const rank = (f: Favorite): number => {
      if (f.unavailable) return 3;
      const card = f.store ? cards.get(f.store.id) : undefined;
      return card ? (card.open ? 0 : 1) : 2;
    };
    return [...visible].sort((a, b) => rank(a) - rank(b));
  }, [query.data, hidden, kind, cards]);

  const columns = width >= 600 ? 3 : 2;
  const tile = Math.floor((Math.min(width, 720) - theme.layout.screenPaddingX * 2 - GAP * (columns - 1)) / columns);

  const setHiddenKey = (key: string, on: boolean) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (on) next.add(key);
      else next.delete(key);
      return next;
    });

  const remove = (f: Favorite) => {
    const id = f.kind === 'store' ? f.store?.id : f.product?.id;
    if (!id) return;
    // Sem rede a mutação ficaria na fila e o item sumiria sem certeza: avisa e não muda nada
    if (!online) {
      toast.show(t('favorites.offlineRemove'));
      return;
    }
    const key = `${f.kind}:${id}`;
    setHiddenKey(key, true);
    mutation.mutate(
      { kind: f.kind, id, on: false, silent: true },
      {
        onError: () => setHiddenKey(key, false),
        onSuccess: () =>
          toast.show(f.kind === 'store' && followed.data?.has(id) ? t('notices.keptOn') : t('favorites.removed'), {
            label: t('favorites.undo'),
            onPress: () => {
              setHiddenKey(key, false);
              mutation.mutate({ kind: f.kind, id, on: true, silent: true });
            },
          }),
      },
    );
  };

  const header = <Header title={t('favorites.title')} />;

  if (!authed) {
    return (
      <Screen header={header}>
        <EmptyState actionLabel={t('favorites.visitorAction')} icon={Heart} onAction={() => router.push({ pathname: '/login', params: { returnTo: '/favorites' } })} testID="favorites.login" text={t('favorites.visitorText')} title={t('favorites.visitorTitle')} />
      </Screen>
    );
  }

  let body;
  if (query.isLoading) {
    body = (
      <View accessibilityLabel={t('common.loading')} style={styles.pad} testID="favorites.skeleton">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton height={72} key={i} style={{ marginBottom: theme.space[3] }} />
        ))}
      </View>
    );
  } else if (query.isError && !query.data) {
    body = (
      <ErrorState offline={!online} onRetry={() => void query.refetch()} retryLabel={t('common.tryAgain')} testID="favorites.error" text={online ? t('states.errorText') : t('states.offlineText')} title={online ? t('states.errorTitle') : t('states.offlineTitle')} />
    );
  } else if (items.length === 0) {
    body = (
      <EmptyState
        actionLabel={kind === 'store' ? t('home.shortcutStores') : t('favorites.emptyAction')}
        icon={Heart}
        onAction={() => router.replace('/')}
        testID="favorites.empty"
        text={kind === 'store' ? undefined : t('favorites.emptyText')}
        title={kind === 'store' ? t('favorites.emptyStoresTitle') : t('favorites.emptyTitle')}
      />
    );
  } else {
    body = (
      <FlashList
        contentContainerStyle={styles.pad}
        data={items}
        extraData={`${followed.dataUpdatedAt}-${push.status}`}
        key={`${kind}-${columns}`}
        keyExtractor={(f) => (f.kind === 'store' ? `s-${f.store?.id}` : `p-${f.product?.id}`)}
        numColumns={kind === 'product' ? columns : 1}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        onEndReachedThreshold={0.6}
        renderItem={({ item }) =>
          item.kind === 'store' && item.store ? (
            <FavoriteStoreRow
              card={cards.get(item.store.id)}
              favorite={item}
              follow={
                followed.data && (!item.unavailable || followed.data.has(item.store.id)) ? (
                  <FollowLine following={followed.data.has(item.store.id)} onPushStatus={push.setStatus} pushStatus={push.status} store={{ id: item.store.id, name: item.store.name }} />
                ) : null
              }
              known={nearby.data !== undefined}
              onOpen={() => router.push(`/store/${item.store?.id}`)}
              onRemove={() => remove(item)}
            />
          ) : item.product ? (
            <View style={styles.cell}>
              <View>
                <ProductTile
                  onPress={() => router.push(`/product/${item.product?.id}`)}
                  product={{
                    id: item.product.id,
                    name: item.product.name,
                    urls: item.product.image.urls,
                    priceCents: item.product.price?.amount ?? null,
                    storeName: item.product.storeName,
                    state: item.unavailable ? 'unavailable' : null,
                  }}
                  testID={`favorites.item-${item.product.id}`}
                  width={tile}
                />
                <View style={styles.heart}>
                  <IconButton color={theme.color.feedback.danger.base} icon={Heart} label={t('favorites.remove', { name: item.product.name })} onPress={() => remove(item)} overPhoto testID={`favorites.remove-${item.product.id}`} weight="fill" />
                </View>
              </View>
            </View>
          ) : null
        }
        testID="favorites.list"
        ListFooterComponent={
          query.isFetchNextPageError ? (
            <Button label={t('common.tryAgain')} onPress={() => void query.fetchNextPage()} variant="text" />
          ) : null
        }
      />
    );
  }

  return (
    <Screen header={header} padded={false} scroll={false} testID="favorites.screen">
      <View style={styles.tabs}>
        <Segmented
          label={t('favorites.title')}
          onChange={setKind}
          options={[
            { value: 'store', label: t('favorites.tabStores'), testID: 'favorites.tab-stores' },
            { value: 'product', label: t('favorites.tabProducts'), testID: 'favorites.tab-products' },
          ]}
          value={kind}
        />
      </View>
      <View style={styles.flex}>{body}</View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tabs: { paddingHorizontal: theme.layout.screenPaddingX, paddingBottom: theme.space[3] },
  pad: { paddingHorizontal: theme.layout.screenPaddingX, paddingBottom: theme.space[8] },
  cell: { paddingBottom: theme.space[4], alignItems: 'center' },
  heart: { position: 'absolute', top: theme.space[1], right: theme.space[1] },
});
