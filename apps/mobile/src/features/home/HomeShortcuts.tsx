import { Pressable, StyleSheet, View } from 'react-native';
import { CaretDown, Heart, Sliders, Star, Ticket, type IconComponent } from '../../components/icons';
import { Text } from '../../components/Text';
import { t, type MessageKey } from '../../i18n';
import { haptic } from '../../lib/haptics';
import { theme } from '../../theme';

export type Shortcut = 'filters' | 'discounts' | 'rating' | 'price' | 'favorites';

const ITEMS: readonly { id: Shortcut; label: MessageKey; icon: IconComponent }[] = [
  { id: 'filters', label: 'home.shortcutFilters', icon: Sliders },
  { id: 'discounts', label: 'home.shortcutDiscounts', icon: Ticket },
  { id: 'rating', label: 'home.shortcutRating', icon: Star },
  { id: 'price', label: 'home.shortcutPrice', icon: CaretDown },
  { id: 'favorites', label: 'home.shortcutFavorites', icon: Heart },
];

export interface HomeShortcutsProps {
  /** "Melhor avaliação" só existe quando ao menos 1 loja tem 3 avaliações ou mais (decisão do CEO). */
  showRating: boolean;
  onPress: (shortcut: Shortcut) => void;
}

/** Atalhos de busca em 1 toque (WB-408): uma linha de células iguais, ícone sobre rótulo, sem rolagem lateral. */
export function HomeShortcuts({ showRating, onPress }: HomeShortcutsProps) {
  return (
    <View accessibilityLabel={t('home.shortcuts')} style={styles.row} testID="home.shortcuts">
      {ITEMS.filter((item) => showRating || item.id !== 'rating').map(({ id, label, icon: Icon }) => (
        <Pressable
          accessibilityLabel={t(label)}
          accessibilityRole="button"
          android_ripple={{ color: theme.color.action.primarySubtlePressed }}
          key={id}
          onPress={() => {
            void haptic('selection');
            onPress(id);
          }}
          style={styles.cell}
          testID={`home.shortcut-${id}`}
        >
          <Icon color={theme.color.action.primary} size={theme.size.iconSm} />
          <Text numberOfLines={2} style={styles.label} variant="micro">
            {t(label)}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: theme.space[1], paddingHorizontal: theme.space[3] },
  cell: { flex: 1, minHeight: 64, alignItems: 'center', gap: theme.space[1], paddingVertical: theme.space[2], borderRadius: theme.radius.control, borderWidth: theme.borderWidth.strong, borderColor: theme.color.border.default },
  label: { textAlign: 'center', color: theme.color.text.primary },
});
