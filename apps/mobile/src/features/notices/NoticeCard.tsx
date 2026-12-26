import type { PublicStoreNotice } from '@webag/shared';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { RemoteImage } from '../../components/RemoteImage';
import { Text } from '../../components/Text';
import { t } from '../../i18n';
import { theme } from '../../theme';
import { ReportButton } from '../report/ReportSheet';
import { noticeDay } from './model';

/** O conteúdo do aviso é da loja: texto puro (sem link clicável), imagem opcional e "Denunciar" (WB-416 C1). */
export function NoticeBody({ notice, imageWidth }: { notice: PublicStoreNotice; imageWidth: number }) {
  return (
    <View style={styles.body} testID={`store.news-${notice.id}`}>
      <Text color="brand" variant="captionStrong">
        {t('notices.cardTitle', { day: noticeDay(notice.publishedAt) })}
      </Text>
      <Text selectable>{notice.text}</Text>
      {notice.image ? <RemoteImage alt={t('notices.imageAlt')} aspectRatio={2} radius={theme.radius.md} urls={notice.image.urls} width={imageWidth} /> : null}
      <ReportButton subject={t('notices.reportSubject')} target="store_notice" targetId={notice.id} testID={`store.news-report-${notice.id}`} />
    </View>
  );
}

export function NoticeCard({ notice }: { notice: PublicStoreNotice }) {
  const { width } = useWindowDimensions();
  return (
    <View style={styles.card}>
      <NoticeBody imageWidth={Math.min(width, 720) - theme.layout.screenPaddingX * 2 - theme.space[3] * 2} notice={notice} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: theme.borderWidth.strong, borderColor: theme.color.brand[500], borderRadius: theme.radius.lg, padding: theme.space[3] },
  body: { gap: theme.space[2] },
});
