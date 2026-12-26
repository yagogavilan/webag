import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Button } from '../../src/components/Button';
import { Header } from '../../src/components/Header';
import { Screen } from '../../src/components/Screen';
import { Text } from '../../src/components/Text';
import { t } from '../../src/i18n';
import { theme } from '../../src/theme';

/** Seções do texto (DEC-159; threat model v1-1 §21.4-2). [validar com jurídico] */
const SECTIONS = ['store', 'block', 'review', 'notices'] as const;

/**
 * DEC-159: o que a loja vê (inclusive o telefone na retirada), o bloqueio automático por falta e como pedir revisão
 * (LGPD art. 20). Texto fixo no app para estar disponível sem depender do admin; a política completa vem da API.
 */
export default function TestOrdersPrivacyScreen() {
  const router = useRouter();
  return (
    <Screen header={<Header title={t('testPrivacy.title')} />} testID="privacy.test-orders">
      <Text color="secondary">{t('testPrivacy.intro')}</Text>
      {SECTIONS.map((section) => (
        <View key={section} style={styles.section} testID={`privacy.test-orders-${section}`}>
          <Text accessibilityRole="header" variant="title2">
            {t(`testPrivacy.${section}Title`)}
          </Text>
          <Text>{t(`testPrivacy.${section}Text`)}</Text>
        </View>
      ))}
      <Button label={t('testPrivacy.policy')} onPress={() => router.push('/legal/privacy')} testID="privacy.test-orders-policy" variant="secondary" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: theme.space[2] },
});
