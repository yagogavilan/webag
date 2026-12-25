import { StyleSheet, View } from 'react-native';
import { Skeleton } from '../../components/Skeleton';
import { t } from '../../i18n';
import { theme } from '../../theme';

/** Esqueleto com a forma do Início v3 (o cabeçalho roxo já está na tela): grade de categorias 5 x 2 e cartões de loja com capa. */
export function HomeSkeleton() {
  return (
    <View accessibilityLabel={t('common.loading')} accessible style={styles.wrap} testID="home.skeleton">
      <View style={styles.row}>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => (
          <View key={i} style={styles.cat}>
            <Skeleton height={52} radius={theme.radius.lg} width={52} />
            <Skeleton height={12} width={48} />
          </View>
        ))}
      </View>
      {[0, 1].map((i) => (
        <View key={i} style={styles.store}>
          <Skeleton height={148} radius={theme.radius.card} />
          <View style={styles.lines}>
            <Skeleton height={20} width="55%" />
            <Skeleton height={14} width="75%" />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: theme.space[6], paddingHorizontal: theme.layout.screenPaddingX, paddingTop: theme.space[5] },
  row: { flexDirection: 'row', flexWrap: 'wrap', rowGap: theme.space[3] },
  cat: { width: '20%', alignItems: 'center', gap: theme.space[1] },
  store: { gap: theme.space[3] },
  lines: { gap: theme.space[2], paddingTop: theme.space[3] },
});
