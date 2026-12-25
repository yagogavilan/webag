import { type ReactNode, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { Logo } from '../../components/Logo';
import { Screen } from '../../components/Screen';
import { Text } from '../../components/Text';
import { t } from '../../i18n';
import { theme } from '../../theme';
import { useRequiredUpdate } from './useRequiredUpdate';

const hostOf = (url: string): string => url.replace(/^https:\/\//i, '').split(/[/?#]/)[0] ?? '';

/** Tela sem saída quando a versão está abaixo do mínimo. Substitui as rotas (o voltar do Android fecha o app). */
export function UpdateRequiredScreen({ downloadUrl }: { downloadUrl: string | null }) {
  const [failed, setFailed] = useState(false);
  const open = () => {
    if (!downloadUrl) return;
    setFailed(false);
    Linking.openURL(downloadUrl).catch(() => setFailed(true));
  };
  return (
    <Screen showOfflineBanner={false} testID="update.screen">
      <View style={styles.center}>
        <Logo height={32} />
        <Text accessibilityRole="header" style={styles.text} variant="title1">
          {t('update.title')}
        </Text>
        <Text color="secondary" style={styles.text}>
          {t('update.text')}
        </Text>
        {downloadUrl ? (
          <>
            <Button label={t('update.action')} onPress={open} size="lg" testID="update.action" />
            <Text color="secondary" style={styles.text} variant="caption">
              {t('update.host', { host: hostOf(downloadUrl) })}
            </Text>
          </>
        ) : (
          <Text style={styles.text} variant="bodyStrong">
            {t('update.noLink')}
          </Text>
        )}
        {failed && downloadUrl ? (
          <Text color="danger" selectable style={styles.text}>
            {t('update.openError', { url: downloadUrl })}
          </Text>
        ) : null}
      </View>
    </Screen>
  );
}

/** Envolve as rotas: verifica a versão ao abrir, sem atrasar a abertura. */
export function UpdateGate({ children }: { children: ReactNode }) {
  const update = useRequiredUpdate();
  if (update) return <UpdateRequiredScreen downloadUrl={update.downloadUrl} />;
  return <>{children}</>;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: theme.space[4] },
  text: { textAlign: 'center' },
});
