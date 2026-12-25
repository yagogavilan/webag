import type { Category } from '@webag/shared';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { ProductArt } from '../../art/ProductArt';
import { categoryObject } from '../../components/category-icons';
import { Text } from '../../components/Text';
import { t } from '../../i18n';
import { Pressy } from '../../motion';
import { theme } from '../../theme';

export interface CategoryGridProps {
  categories: readonly Category[];
  onOpen: (category: Category) => void;
}

/**
 * Colunas da grade: 5 (cabe até 10 categorias em 2 linhas em 360 a 390 px, célula de 65 px ou mais); 4 em tela estreita;
 * 3 com fonte do sistema acima de 1,4x (o nome não pode ser cortado).
 */
export function categoryColumns(width: number, fontScale: number): number {
  if (fontScale > 1.4) return 3;
  return width < 340 ? 4 : 5;
}

const SIDE = theme.space[2];
const TILE = 52;
const ART = 46;
/** Cores base dos objetos (neutras e de loja: nunca pastel de arco-íris). */
const ARTS = ['#C02EF0', '#4E6E91', '#D99A3D', '#26231F', '#C8945A', '#D2553A'] as const;

/** Todas as categorias na tela, sem rolagem lateral (WB-407): mais categorias = mais linhas. */
export function CategoryGrid({ categories, onOpen }: CategoryGridProps) {
  const { width, fontScale } = useWindowDimensions();
  const columns = categoryColumns(width, fontScale);
  const cell = Math.floor((Math.min(width, 720) - SIDE * 2) / columns);
  return (
    <View accessibilityLabel={t('home.categories')} style={styles.grid} testID="home.categories">
      {categories.map((item, index) => (
        <Pressy
          accessibilityLabel={t('home.categoryA11y', { name: item.name })}
          accessibilityRole="button"
          feedback="selection"
          key={item.id}
          onPress={() => onOpen(item)}
          style={[styles.cell, { width: cell }]}
          testID={`home.category-${item.id}`}
        >
          <View style={[styles.tile, index === 0 && styles.tileInk]}>
            <ProductArt color={ARTS[index % ARTS.length] as string} name={categoryObject(item.icon, item.name)} size={ART} />
          </View>
          <Text numberOfLines={2} style={styles.name} variant="micro">
            {item.name}
          </Text>
        </Pressy>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-start', paddingHorizontal: SIDE, rowGap: theme.space[3] },
  cell: { alignItems: 'center', gap: theme.space[1], minHeight: 72 },
  tile: { width: TILE, height: TILE, borderRadius: theme.radius.lg, backgroundColor: theme.color.surface.studio, alignItems: 'center', justifyContent: 'center' },
  tileInk: { backgroundColor: theme.color.surface.ink },
  name: { textAlign: 'center', color: theme.color.text.primary },
});
