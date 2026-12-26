import { StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { Text } from '../../components/Text';
import { t } from '../../i18n';
import { theme } from '../../theme';
import { enablePush, openNotificationSettings, type PushStatus } from '../notifications/push';

/**
 * A escolha está salva, mas o aparelho não deixa o aviso chegar (WB-413 C3). Nunca pedida: dá para pedir aqui; negada: só os ajustes.
 */
export function PushOffNotice({ status, onStatus, testID }: { status: PushStatus | null; onStatus: (s: PushStatus) => void; testID: string }) {
  if (status === null || status === 'granted') return null;
  const ask = status === 'undetermined';
  return (
    <View accessibilityLiveRegion="polite" style={styles.box} testID={testID}>
      <Text color="warning" variant="captionStrong">
        {t('notices.pushOff')}
      </Text>
      <Button
        label={ask ? t('notices.askAccept') : t('notices.openSettings')}
        onPress={() => void (ask ? enablePush().then(onStatus) : openNotificationSettings())}
        style={styles.action}
        testID="store.follow-open-settings"
        variant="text"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'flex-start', gap: theme.space[1] },
  action: { alignSelf: 'flex-start', minWidth: 0, paddingHorizontal: 0 },
});
