import { StyleSheet, View } from 'react-native';
import { RemoteImage } from '../../components/RemoteImage';
import { Star } from '../../components/icons';
import { OfferSeal } from '../../components/Sticker';
import { Text } from '../../components/Text';
import { t } from '../../i18n';
import { formatMoney } from '../../lib/format';
import { Pressy } from '../../motion';
import { theme } from '../../theme';
import { formatRating, ratingA11y } from './format';
import { productFallback } from './image';
import { Price } from './Price';
import type { ProductTileData } from './ProductTile';

const PHOTO = 88;

export interface ProductRowProps {
  product: ProductTileData;
  onPress: () => void;
  onPressIn?: () => void;
  testID?: string;
}

/** Produto em linha (spec v1.2 §2): foto 88, nome em 2 linhas, loja e preço com o desconto, para comparar linha a linha. */
export function ProductRow({ product, onPress, onPressIn, testID }: ProductRowProps) {
  const closed = product.state === 'closed';
  const promo = product.originalCents != null && product.priceCents !== null && product.originalCents > product.priceCents;
  const label = [
    product.name,
    product.priceCents !== null ? formatMoney(product.priceCents) : null,
    promo && product.discountPercent ? t('catalog.off', { pct: product.discountPercent }) : null,
    product.storeName ? `${t('catalog.storeOf')} ${product.storeName}` : null,
    product.storeRating ? ratingA11y(product.storeRating) : null,
    closed ? (product.closedText ?? t('catalog.closed')) : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <Pressy accessibilityLabel={label} accessibilityRole="button" onPress={onPress} onPressIn={onPressIn} style={styles.row} testID={testID}>
      <RemoteImage fallback={productFallback(product.name)} height={PHOTO} radius={theme.radius.lg} urls={product.urls} width={PHOTO} />
      <View style={styles.info}>
        <Text numberOfLines={2} variant="bodyStrong">
          {product.name}
        </Text>
        {product.storeName ? (
          <View style={styles.store}>
            <Text color="secondary" numberOfLines={1} style={styles.storeName} variant="caption">
              {product.storeName}
            </Text>
            {product.storeRating ? (
              <>
                <Star color={theme.color.rating.star} size={16} weight="fill" />
                <Text color="secondary" testID={testID ? `${testID}.rating` : undefined} variant="caption">
                  {formatRating(product.storeRating)}
                </Text>
              </>
            ) : null}
          </View>
        ) : null}
        {closed ? (
          <Text color="warning" numberOfLines={1} variant="captionStrong">
            {product.closedText ?? t('catalog.closed')}
          </Text>
        ) : null}
        <View style={styles.price}>
          {product.priceCents !== null ? <Price cents={product.priceCents} originalCents={product.originalCents ?? null} discountPercent={product.discountPercent ?? null} /> : null}
          {promo && product.discountPercent ? <OfferSeal label={t('catalog.off', { pct: product.discountPercent })} /> : null}
        </View>
      </View>
    </Pressy>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: theme.space[3], paddingVertical: theme.space[3], borderBottomWidth: theme.borderWidth.hairline, borderBottomColor: theme.color.border.subtle, minHeight: PHOTO },
  info: { flex: 1, gap: theme.space[1] },
  store: { flexDirection: 'row', alignItems: 'center', gap: theme.space[1] },
  storeName: { flexShrink: 1 },
  price: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: theme.space[2], marginTop: 'auto' },
});
