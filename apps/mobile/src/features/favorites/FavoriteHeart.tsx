import { type StyleProp, StyleSheet, View, type ViewStyle } from 'react-native';
import { Heart } from '../../components/icons';
import { IconButton } from '../../components/IconButton';
import { t } from '../../i18n';
import { theme } from '../../theme';
import { useApplyPendingFavorite, useFavorite } from './hooks';

export interface FavoriteHeartProps {
  storeId: string;
  storeName: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Coração sobre o card de loja (spec v1.2 §1.4, WB-409): fica FORA do link do card, 44 x 44, fundo branco. Visitante entra e a
 * loja fica favoritada ao voltar (WB-005 C2). Favoritar não ativa novidades.
 */
export function FavoriteHeart({ storeId, storeName, style, testID }: FavoriteHeartProps) {
  const favorite = useFavorite('store', storeId, storeName);
  useApplyPendingFavorite(favorite.applyPending, true);
  return (
    <View style={[styles.wrap, style]}>
      <IconButton
        color={favorite.isFavorite ? theme.color.action.primary : theme.color.text.primary}
        icon={Heart}
        label={t(favorite.isFavorite ? 'favorites.remove' : 'favorites.add', { name: storeName })}
        onPress={favorite.toggle}
        overPhoto
        testID={testID}
        weight={favorite.isFavorite ? 'fill' : 'regular'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: theme.space[2], right: theme.space[2] },
});
