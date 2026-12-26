import { FlashList } from '@shopify/flash-list';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PromoItem } from '@webag/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { fetchPromoPage } from '../../../src/api/catalog-api';
import { ApiError } from '../../../src/api/problem';
import { Banner } from '../../../src/components/Banner';
import { CaretRight, Tag } from '../../../src/components/icons';
import { Header } from '../../../src/components/Header';
import { RemoteImage } from '../../../src/components/RemoteImage';
import { Screen } from '../../../src/components/Screen';
import { Skeleton } from '../../../src/components/Skeleton';
import { EmptyState, ErrorState } from '../../../src/components/StateViews';
import { Text } from '../../../src/components/Text';
import { logoFallback, productFallback } from '../../../src/features/catalog/image';
import { Price } from '../../../src/features/catalog/Price';
import { coverColor } from '../../../src/features/catalog/StoreRow';
import { shortDate } from '../../../src/features/notices/model';
import { t } from '../../../src/i18n';
import { useOnline } from '../../../src/lib/useOnline';
import { Pressy } from '../../../src/motion';
import { theme } from '../../../src/theme';

/**
 * Página de promoção (WB-412), aberta pelo banner. Título, texto, imagem e itens na ordem do admin, com o preço vigente (a página
 * não muda preço, RN-T10). O servidor já tira o que está indisponível.
 *
 * O 410 `PROMO_ENDED` vale tanto para "período encerrado" quanto para "sem item disponível", sem nada que os separe. Por isso
 * "terminou" só aparece quando o app sabe que a data de fim passou; nos demais casos o texto não afirma o motivo (WB-412 C4).
 */
export default function PromoScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const pageId = String(id ?? '');
  const router = useRouter();
  const client = useQueryClient();
  const online = useOnline();
  const { width } = useWindowDimensions();
  const query = useQuery({ queryKey: ['promo-page', pageId], queryFn: ({ signal }) => fetchPromoPage(pageId, signal), staleTime: 60_000, retry: false });
  const data = query.data;
  const gone = query.error instanceof ApiError && (query.error.status === 410 || query.error.status === 404 || query.error.status === 400);
  const ended = gone && !!data?.endsAt && Date.parse(data.endsAt) <= query.errorUpdatedAt;
  const nothingToShow = gone || data?.items.length === 0;

  // Sem o que mostrar: o banner sai do carrossel na próxima olhada (WB-412 C4)
  useEffect(() => {
    if (nothingToShow) void client.invalidateQueries({ queryKey: ['banners'] });
  }, [nothingToShow, client]);

  const header = <Header title={t('promo.header')} />;
  const toOffers = () => router.replace({ pathname: '/results', params: { promo: '1', sort: 'discount', title: t('results.discountsTitle') } });
  const imageWidth = Math.min(width, 720) - theme.layout.screenPaddingX * 2;

  if (gone) {
    return (
      <Screen header={header}>
        <EmptyState actionLabel={t('promo.seeOffers')} icon={Tag} onAction={toOffers} testID={ended ? 'promo.ended' : 'promo.unavailable'} title={t(ended ? 'promo.ended' : 'promo.unavailable')} />
      </Screen>
    );
  }
  if (!data) {
    if (query.isError) {
      return (
        <Screen header={header}>
          <ErrorState offline={!online} onRetry={() => void query.refetch()} retryLabel={t('common.tryAgain')} testID="promo.error" text={online ? t('states.errorText') : t('states.offlineText')} title={online ? t('states.errorTitle') : t('states.offlineTitle')} />
        </Screen>
      );
    }
    return (
      <Screen header={header} testID="promo.skeleton">
        <Skeleton height={imageWidth / 2} radius={theme.radius.lg} />
        <Skeleton height={28} width="70%" />
        <Skeleton height={16} />
        {[0, 1, 2].map((i) => (
          <Skeleton height={88} key={i} />
        ))}
      </Screen>
    );
  }

  const open = (item: PromoItem) => router.push(item.type === 'store' ? `/store/${item.id}` : `/product/${item.id}`);

  return (
    <Screen header={header} padded={false} scroll={false} testID="promo.screen">
      <FlashList
        ListHeaderComponent={
          <View style={styles.head}>
            {!online ? <Banner text={t('states.offlineText')} tone="warning" /> : null}
            <RemoteImage alt={data.title} aspectRatio={2} fallback={{ art: 'purse', seed: data.id }} priority="high" radius={theme.radius.lg} urls={data.image.urls} width={imageWidth} />
            <Text accessibilityRole="header" variant="display">
              {data.title}
            </Text>
            {data.text ? <Text>{data.text}</Text> : null}
            {data.endsAt ? (
              <Text color="secondary" testID="promo.ends" variant="captionStrong">
                {t('promo.until', { date: shortDate(new Date(data.endsAt)) })}
              </Text>
            ) : null}
          </View>
        }
        ListFooterComponent={
          data.items.length > 0 ? (
            <Text color="secondary" style={styles.note} variant="caption">
              {t('promo.note')}
            </Text>
          ) : null
        }
        ListEmptyComponent={<EmptyState actionLabel={t('promo.seeOffers')} icon={Tag} onAction={toOffers} testID="promo.empty" title={t('promo.noItems')} />}
        contentContainerStyle={styles.list}
        data={data.items}
        getItemType={(item) => item.type}
        keyExtractor={(item) => `${item.type}-${item.id}`}
        renderItem={({ item }) => <PromoRow item={item} onPress={() => open(item)} />}
        testID="promo.list"
      />
    </Screen>
  );
}

function PromoRow({ item, onPress }: { item: PromoItem; onPress: () => void }) {
  const product = item.type === 'product';
  return (
    <Pressy accessibilityRole="button" onPress={onPress} style={styles.row} testID={`promo.item-${item.id}`}>
      <RemoteImage
        fallback={product ? productFallback(item.name) : logoFallback(item.name, coverColor(item.storeId))}
        height={theme.size.thumb}
        radius={theme.radius.lg}
        urls={item.image.urls}
        width={theme.size.thumb}
      />
      <View style={styles.texts}>
        <Text numberOfLines={2} variant="bodyStrong">
          {item.name}
        </Text>
        {product ? (
          <Text color="secondary" numberOfLines={1} variant="caption">
            {item.storeName}
          </Text>
        ) : (
          <Text color="secondary" variant="caption">
            {t('promo.seeStore')}
          </Text>
        )}
        {product && item.price ? <Price cents={item.price.amount} discountPercent={item.discountPercent} originalCents={item.originalPrice?.amount ?? null} seal /> : null}
      </View>
      <CaretRight color={theme.color.text.secondary} size={theme.size.iconSm} />
    </Pressy>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: theme.layout.screenPaddingX, paddingBottom: theme.space[8] },
  head: { gap: theme.space[3], paddingBottom: theme.space[3] },
  note: { paddingTop: theme.space[4] },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space[3], minHeight: 104, paddingVertical: theme.space[2], borderBottomWidth: theme.borderWidth.hairline, borderBottomColor: theme.color.border.subtle },
  texts: { flex: 1, gap: theme.space[1] },
});
