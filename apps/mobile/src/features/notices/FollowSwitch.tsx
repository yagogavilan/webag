import { StyleSheet, Switch, View } from 'react-native';
import { theme } from '../../theme';

/** A mesma chave em toda tela, num espaço de 48 de altura; o estado é dito em texto ao lado, nunca só por cor. */
export function FollowSwitch({ value, disabled, label, onChange, testID }: { value: boolean; disabled?: boolean; label: string; onChange: (on: boolean) => void; testID: string }) {
  return (
    <View style={styles.slot}>
      <Switch
        accessibilityLabel={label}
        accessibilityRole="switch"
        disabled={disabled}
        ios_backgroundColor={theme.color.neutral[300]}
        onValueChange={onChange}
        testID={testID}
        thumbColor={theme.color.neutral[0]}
        trackColor={{ false: theme.color.neutral[500], true: theme.color.action.primary }}
        value={value}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { minHeight: theme.size.touchMin, minWidth: theme.size.touchMin, alignItems: 'flex-end', justifyContent: 'center' },
});
