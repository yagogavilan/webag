import { Pressable, StyleSheet, View } from 'react-native';
import { CaretDown, MagnifyingGlass, MapPin } from '../../components/icons';
import { DiagonalBlock } from '../../components/DiagonalBlock';
import { Logo } from '../../components/Logo';
import { Text } from '../../components/Text';
import { t } from '../../i18n';
import { Pressy } from '../../motion';
import { theme } from '../../theme';
import { CartButton } from '../cart/CartButton';

export interface HomeHeroProps {
  topInset: number;
  addressLabel: string | null;
  modeLabel: string;
  /** Em retirada a pílula diz "Retirar perto de …" (o seletor Entrega/Retirada fica na folha de endereços). */
  pickup?: boolean;
  onAddress: () => void;
  onSearch: () => void;
}

const HEIGHT = 134;
const BLOCK = 104;

/**
 * Cabeçalho do Início (spec v1.2 §1): compacto para categorias, atalhos e lojas aparecerem na primeira tela. Símbolo, endereço em
 * pílula noite (texto pequeno nunca sobre o roxo, que reprova AA), sacola e busca noite atravessando o corte diagonal.
 */
export function HomeHero({ topInset, addressLabel, modeLabel, pickup = false, onAddress, onSearch }: HomeHeroProps) {
  const visible = addressLabel ? (pickup ? t('home.pickupAtAddress', { address: addressLabel }) : addressLabel) : t('home.pickAddress');
  return (
    <View style={{ height: HEIGHT + topInset }} testID="home.hero">
      <DiagonalBlock color={theme.color.brand[500]} height={BLOCK + topInset} style={StyleSheet.absoluteFill} />
      <View style={[styles.content, { paddingTop: topInset + theme.space[2] }]}>
        <View style={styles.top}>
          <Logo height={24} tone="onBrand" variant="symbol" />
          <Pressable
            accessibilityHint={t('home.pickAddress')}
            accessibilityLabel={addressLabel ? `${modeLabel} ${addressLabel}` : t('home.pickAddress')}
            accessibilityRole="button"
            onPress={onAddress}
            style={styles.address}
            testID="home.address"
          >
            <MapPin color={theme.color.accent.base} size={20} weight="duotone" />
            <Text numberOfLines={1} style={styles.addressText} variant="bodyStrong">
              {visible}
            </Text>
            <CaretDown color={theme.color.neutral[0]} size={16} />
          </Pressable>
          <CartButton onBrand />
        </View>
        <View accessible accessibilityLabel={t('home.heroTitle')} accessibilityRole="header" style={styles.srOnly} testID="home.greeting" />
      </View>
      <Pressy accessibilityLabel={t('home.searchPlaceholder')} accessibilityRole="search" onPress={onSearch} style={styles.search} testID="home.search-bar">
        <MagnifyingGlass color={theme.color.accent.base} duo={theme.color.accent.base} size={24} weight="duotone" />
        <Text style={styles.searchText} variant="body">
          {t('home.searchPlaceholder')}
        </Text>
      </Pressy>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: theme.layout.screenPaddingX },
  top: { flexDirection: 'row', alignItems: 'center', gap: theme.space[2], minHeight: 52 },
  address: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: theme.space[2], backgroundColor: theme.color.surface.ink, borderRadius: theme.radius.control, paddingHorizontal: theme.space[3] },
  addressText: { flex: 1, color: theme.color.text.onInk },
  srOnly: { position: 'absolute', width: 1, height: 1, opacity: 0 },
  search: { position: 'absolute', left: theme.space[5], right: theme.space[5], bottom: 0, minHeight: 56, borderRadius: theme.radius.lg, backgroundColor: theme.color.surface.ink, flexDirection: 'row', alignItems: 'center', gap: theme.space[3], paddingHorizontal: theme.space[4] },
  searchText: { color: theme.color.text.onInkMuted },
});
