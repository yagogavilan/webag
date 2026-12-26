import { useQuery } from '@tanstack/react-query';
import type { PublicStoreNotice } from '@webag/shared';
import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { fetchStoreNotice, fetchStoreNotices } from '../../api/notices-api';
import { ApiError } from '../../api/problem';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/Button';
import { Skeleton } from '../../components/Skeleton';
import { Text } from '../../components/Text';
import { t } from '../../i18n';
import { useOnline } from '../../lib/useOnline';
import { theme } from '../../theme';
import { NoticeBody, NoticeCard } from './NoticeCard';

export const storeNoticesKey = (storeId: string) => ['store-notices', storeId] as const;

/**
 * Novidades no ar (7 dias) na página da loja. É um bloco opcional: carregando, vazio ou com erro, não ocupa espaço nem atrapalha a
 * vitrine (spec v1.2 §4.3).
 */
export function StoreNews({ storeId }: { storeId: string }) {
  const [all, setAll] = useState(false);
  const query = useQuery({ queryKey: storeNoticesKey(storeId), queryFn: ({ signal }) => fetchStoreNotices(storeId, signal), staleTime: 60_000 });
  const notices: PublicStoreNotice[] = query.data?.data ?? [];
  if (notices.length === 0) return null;
  const shown = all ? notices : notices.slice(0, 1);
  return (
    <View style={styles.list} testID="store.news">
      {shown.map((n) => (
        <NoticeCard key={n.id} notice={n} />
      ))}
      {notices.length > 1 && !all ? <Button label={t('notices.seeAll', { count: notices.length })} onPress={() => setAll(true)} testID="store.news-all" variant="text" /> : null}
    </View>
  );
}

/**
 * O aviso que o cliente tocou no push (WB-415 C1, C4). O id vem de fora: só vale o que o servidor devolver E se for desta loja.
 */
export function PushedNotice({ storeId, noticeId }: { storeId: string; noticeId: string }) {
  const online = useOnline();
  const { width } = useWindowDimensions();
  const [open, setOpen] = useState(true);
  const query = useQuery({ queryKey: ['store-notice', noticeId], queryFn: ({ signal }) => fetchStoreNotice(noticeId, signal), staleTime: 0, retry: false });
  const removed = query.error instanceof ApiError && (query.error.status === 410 || query.error.status === 404);
  const notice = query.data && query.data.storeId === storeId ? query.data : null;
  // aviso de outra loja: ignora em silêncio (deep link montado fora do app)
  if (query.data && !notice) return null;

  return (
    <BottomSheet onClose={() => setOpen(false)} testID="store.pushed-notice" title={t('notices.sheetTitle')} visible={open}>
      {query.isLoading ? (
        <View style={styles.list}>
          <Skeleton height={20} width="40%" />
          <Skeleton height={48} />
        </View>
      ) : removed ? (
        <Text testID="store.notice-removed" variant="bodyStrong">
          {t('notices.removed')}
        </Text>
      ) : notice ? (
        <NoticeBody imageWidth={Math.min(width, 440) - theme.layout.screenPaddingX * 2} notice={notice} />
      ) : (
        <View style={styles.list} testID="store.notice-error">
          <Text>{online ? t('notices.loadError') : t('states.offlineText')}</Text>
          <Button label={t('common.tryAgain')} onPress={() => void query.refetch()} variant="secondary" />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  list: { gap: theme.space[2] },
});
