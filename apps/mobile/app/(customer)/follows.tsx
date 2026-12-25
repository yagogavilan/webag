import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery } from '@tanstack/react-query';
import type { FollowedStorePage } from '@webag/shared';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { fetchFollows } from '../../src/api/notices-api';
import { useSession } from '../../src/api/session';
import { Badge } from '../../src/components/Badge';
import { Banner } from '../../src/components/Banner';
import { Button } from '../../src/components/Button';
import { Header } from '../../src/components/Header';
import { Bell, Storefront } from '../../src/components/icons';
import { RemoteImage } from '../../src/components/RemoteImage';
import { Screen } from '../../src/components/Screen';
import { Skeleton } from '../../src/components/Skeleton';
import { EmptyState, ErrorState } from '../../src/components/StateViews';
import { Text } from '../../src/components/Text';
import { logoFallback } from '../../src/features/catalog/image';
import { coverColor } from '../../src/features/catalog/StoreRow';
import { FollowSwitch } from '../../src/features/notices/FollowSwitch';
import { FOLLOWS_LIST_KEY } from '../../src/features/notices/hooks';
import { useFollowToggle } from '../../src/features/notices/useFollowToggle';
import { usePushPermission } from '../../src/features/notices/usePushPermission';
import { enablePush, openNotificationSettings } from '../../src/features/notifications/push';
import { t } from '../../src/i18n';
import { useOnline } from '../../src/lib/useOnline';
import { theme } from '../../src/theme';

type Followed = FollowedStorePage['data'][number];

/** "Lojas que eu sigo" (WB-413 C4, C5): ver e desligar as novidades. Desligar é imediato, com "Desfazer". */
export default function FollowsScreen() {
  const router = useRouter();
  const online = useOnline();
  const authed = useSession().status === 'authenticated';
  const query = useInfiniteQuery({
    queryKey: FOLLOWS_LIST_KEY,
    queryFn: ({ pageParam }) => fetchFollows({ limit: 20, ...(pageParam ? { cursor: pageParam } : {}) }),
    initialPageParam: '' as string,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: authed,
    staleTime: 60_000,
  });
  const items = useMemo(() => query.data?.pages.flatMap((p) => p.data) ?? [], [query.data]);
  const push = usePushPermission(authed);
  const header = <Header title={t('notices.followsTitle')} />;

  if (!authed) {
    return (
      <Screen header={header}>
        <EmptyState actionLabel={t('favorites.visitorAction')} icon={Bell} onAction={() => router.push({ pathname: '/login', params: { returnTo: '/follows' } })} testID="follows.login" text={t('notices.followsVisitorText')} title={t('notices.followsVisitorTitle')} />
      </Screen>
    );
  }

  let body;
  if (query.isLoading) {
    body = (
      <View accessibilityLabel={t('common.loading')} style={styles.pad} testID="follows.skeleton">
        {[0, 1, 2].map((i) => (
          <Skeleton height={64} key={i} style={{ marginBottom: theme.space[3] }} />
        ))}
      </View>
    );
  } else if (query.isError && !query.data) {
    body = <ErrorState offline={!online} onRetry={() => void query.refetch()} retryLabel={t('common.tryAgain')} testID="follows.error" text={online ? t('states.errorText') : t('states.offlineText')} title={online ? t('states.errorTitle') : t('states.offlineTitle')} />;
  } else if (items.length === 0) {
    body = <EmptyState actionLabel={t('notices.followsEmptyAction')} icon={Storefront} onAction={() => router.replace('/')} testID="follows.empty" title={t('notices.followsEmpty')} />;
  } else {
    const off = push.status !== null && push.status !== 'granted';
    body = (
      <FlashList
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <Text color="secondary">{t('notices.followsHint')}</Text>
            {off ? (
              <Banner
                actionLabel={push.status === 'undetermined' ? t('notices.askAccept') : t('notices.openSettings')}
                onAction={() => void (push.status === 'undetermined' ? enablePush().then(push.setStatus) : openNotificationSettings())}
                testID="follows.push-off"
                text={t('notices.pushOff')}
                tone="warning"
              />
            ) : null}
          </View>
        }
        contentContainerStyle={styles.pad}
        data={items}
        keyExtractor={(f) => f.storeId}
        onEndReached={() => {
          if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
        }}
        onEndReachedThreshold={0.6}
        renderItem={({ item }) => <FollowedRow onOpen={() => router.push(`/store/${item.storeId}`)} store={item} />}
        testID="follows.list"
        ListFooterComponent={query.isFetchNextPageError ? <Button label={t('common.tryAgain')} onPress={() => void query.fetchNextPage()} variant="text" /> : null}
      />
    );
  }

  return (
    <Screen header={header} padded={false} scroll={false} testID="follows.screen">
      <View style={styles.flex}>{body}</View>
    </Screen>
  );
}

function FollowedRow({ store, onOpen }: { store: Followed; onOpen: () => void }) {
  const follow = useFollowToggle({ id: store.storeId, name: store.storeName });
  return (
    <View style={styles.row}>
      <Pressable accessibilityLabel={store.available ? store.storeName : `${store.storeName}, ${t('notices.followsUnavailable')}`} accessibilityRole="button" disabled={!store.available} onPress={onOpen} style={styles.main} testID={`follows.item-${store.storeId}`}>
        <RemoteImage fallback={logoFallback(store.storeName, coverColor(store.storeId))} height={theme.size.avatarMd} radius={theme.radius.lg} urls={store.logo.urls} width={theme.size.avatarMd} />
        <View style={styles.texts}>
          <Text numberOfLines={2} variant="bodyStrong">
            {store.storeName}
          </Text>
          {store.available ? null : <Badge label={t('notices.followsUnavailable')} />}
        </View>
      </Pressable>
      <FollowSwitch disabled={follow.busy} label={t('notices.rowA11y', { name: store.storeName })} onChange={(on) => void (on ? follow.turnOn() : follow.turnOff())} testID={`follows.switch-${store.storeId}`} value />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  pad: { paddingHorizontal: theme.layout.screenPaddingX, paddingBottom: theme.space[8] },
  listHeader: { gap: theme.space[3], paddingBottom: theme.space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space[2], minHeight: 72, borderBottomWidth: theme.borderWidth.hairline, borderBottomColor: theme.color.border.subtle },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.space[3], paddingVertical: theme.space[3] },
  texts: { flex: 1, gap: theme.space[1], alignItems: 'flex-start' },
});
