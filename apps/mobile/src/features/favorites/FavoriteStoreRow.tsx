import type { Favorite } from '@webag/shared';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Badge } from '../../components/Badge';
import { Heart, Star } from '../../components/icons';
import { IconButton } from '../../components/IconButton';
import { RemoteImage } from '../../components/RemoteImage';
import { Text } from '../../components/Text';
import { t } from '../../i18n';
import { theme } from '../../theme';
import { deliveryEta } from '../catalog/eta';
import { closedLabel, formatDistance, formatFee, formatRating, ratingA11y } from '../catalog/format';
import { logoFallback } from '../catalog/image';
import { coverColor } from '../catalog/StoreRow';

export interface FavoriteStoreRowProps {
  favorite: Favorite;
  /** O endereço atual foi enviado: sem `delivery`, a loja não entrega ali. */
  hasPoint: boolean;
  onOpen: () => void;
  onRemove: () => void;
  /** Linha das novidades (opt-in separado do favorito); ausente enquanto não se sabe quem o cliente segue. */
  follow?: ReactNode;
}

/** Loja favorita (spec v1.2 §5): situação com horário, nota, previsão e entrega; indisponível fica até o cliente remover. */
export function FavoriteStoreRow({ favorite, hasPoint, onOpen, onRemove, follow }: FavoriteStoreRowProps) {
  const store = favorite.store;
  if (!store) return null;
  const live = !favorite.unavailable && typeof store.open === 'boolean';
  const delivery = live ? (store.delivery ?? null) : null;
  const range = delivery ? deliveryEta(delivery) : null;
  const status = live ? (store.open ? t('catalog.open') : closedLabel(store.opensAt ?? null)) : null;
  const rating = live ? (store.rating ?? null) : null;
  const fee = delivery ? formatFee(delivery.feeCents) : null;
  const meta = [
    range ? `${range.start} – ${range.end}` : null,
    fee ? `${t('catalog.delivery')} ${fee}` : null,
    live && typeof store.distanceM === 'number' ? formatDistance(store.distanceM) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const out = live && hasPoint && delivery === null;
  const label = [store.name, favorite.unavailable ? t('favorites.unavailable') : null, status, rating ? ratingA11y(rating) : null, meta, out ? t('favorites.outOfReach') : null].filter(Boolean).join(', ');
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <Pressable accessibilityLabel={label} accessibilityRole="button" onPress={onOpen} style={styles.main} testID={`favorites.item-${store.id}`}>
          <RemoteImage fallback={logoFallback(store.name, coverColor(store.id))} height={theme.size.avatarMd} radius={theme.radius.lg} urls={store.logo.urls} width={theme.size.avatarMd} />
          <View style={styles.texts}>
            <Text numberOfLines={1} variant="bodyStrong">
              {store.name}
            </Text>
            {favorite.unavailable ? <Badge label={t('favorites.unavailable')} /> : null}
            {status ? (
              <View style={styles.rating}>
                {rating ? (
                  <>
                    <Star color={theme.color.rating.star} size={16} weight="fill" />
                    <Text color="secondary" variant="caption">
                      {`${formatRating(rating)} · `}
                    </Text>
                  </>
                ) : null}
                <Text color={store.open ? 'secondary' : 'warning'} testID={`favorites.status-${store.id}`} variant="captionStrong">
                  {status}
                </Text>
              </View>
            ) : null}
            {meta ? (
              <Text color="secondary" variant="caption">
                {meta}
              </Text>
            ) : null}
            {out ? (
              <Text color="secondary" variant="caption">
                {t('favorites.outOfReach')}
              </Text>
            ) : null}
          </View>
        </Pressable>
        <IconButton color={theme.color.action.primary} icon={Heart} label={t('favorites.remove', { name: store.name })} onPress={onRemove} testID={`favorites.remove-${store.id}`} weight="fill" />
      </View>
      {follow}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderBottomWidth: theme.borderWidth.hairline, borderBottomColor: theme.color.border.subtle },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.space[2], minHeight: 72 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: theme.space[3], paddingVertical: theme.space[3] },
  texts: { flex: 1, gap: theme.space[1], alignItems: 'flex-start' },
  rating: { flexDirection: 'row', alignItems: 'center', gap: theme.space[1], flexWrap: 'wrap' },
});
