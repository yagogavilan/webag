import { StyleSheet, View } from 'react-native';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/Button';
import { Text } from '../../components/Text';
import { t } from '../../i18n';
import { theme } from '../../theme';

/** Explicação antes do diálogo do sistema, no momento em que o cliente liga as novidades (WB-413 C2). */
export function PushAskSheet({ visible, onAccept, onLater }: { visible: boolean; onAccept: () => void; onLater: () => void }) {
  return (
    <BottomSheet hideClose onClose={onLater} testID="push-permission.sheet" title={t('notices.askTitle')} visible={visible}>
      <View style={styles.box}>
        <Text>{t('notices.askText')}</Text>
        <Button label={t('notices.askAccept')} onPress={onAccept} size="lg" testID="push-permission.accept" />
        <Button label={t('notices.askLater')} onPress={onLater} testID="push-permission.later" variant="text" />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  box: { gap: theme.space[3] },
});
