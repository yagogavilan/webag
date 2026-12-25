import type { CategoryNode } from '@webag/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { BottomSheet } from '../../components/BottomSheet';
import { Button } from '../../components/Button';
import { Check } from '../../components/icons';
import { TextField } from '../../components/TextField';
import { Text } from '../../components/Text';
import { t, type MessageKey } from '../../i18n';
import { haptic } from '../../lib/haptics';
import { theme } from '../../theme';
import { centsToField, DISCOUNTS, DISTANCES_KM, NO_FILTERS, parseMoneyToCents, PRICE_PRESETS, priceRangeInvalid, RATINGS, type Filters } from './filters';

export interface FiltersSheetProps {
  visible: boolean;
  filters: Filters;
  categories: readonly CategoryNode[];
  /** Aba Lojas: sem preço e desconto (a API não filtra loja por produto). */
  forStores: boolean;
  /** Só com loja de 3+ avaliações perto: antes disso o filtro de nota não existe (spec v1.2 §1.3). */
  showRating?: boolean;
  /** Só com alguma loja de entrega grátis perto (WB-408 C7). */
  showFreeDelivery?: boolean;
  /** Tela de categoria: a categoria é o próprio contexto e não aparece como filtro. */
  hideCategory?: boolean;
  onApply: (next: Filters) => void;
  onClose: () => void;
}

const PRESET_LABELS: Record<string, MessageKey> = { 'upto-50': 'filters.priceUpTo50', '50-100': 'filters.price50to100', '100-200': 'filters.price100to200', 'over-200': 'filters.priceOver200' };

/** Folha "Filtros" (D7): rascunho local, nada muda até "Ver resultados". Preço em faixas e campos (sem slider: ruim para acessibilidade). */
export function FiltersSheet({ visible, filters, categories, forStores, showRating = true, showFreeDelivery = true, hideCategory, onApply, onClose }: FiltersSheetProps) {
  const [draft, setDraft] = useState<Filters>(filters);
  const [minText, setMinText] = useState(centsToField(filters.minPriceCents));
  const [maxText, setMaxText] = useState(centsToField(filters.maxPriceCents));
  const [syncedFor, setSyncedFor] = useState(filters);

  // reabre com os filtros atuais (o pai pode ter removido um chip com o "x")
  if (syncedFor !== filters) {
    setSyncedFor(filters);
    setDraft(filters);
    setMinText(centsToField(filters.minPriceCents));
    setMaxText(centsToField(filters.maxPriceCents));
  }

  const min = parseMoneyToCents(minText);
  const max = parseMoneyToCents(maxText);
  const invalid = priceRangeInvalid(min, max);

  const apply = () => {
    if (invalid) {
      void haptic('error');
      return;
    }
    // na aba Lojas os filtros de produto não são editados: o que já valia na aba Produtos continua
    onApply({ ...draft, minPriceCents: forStores ? filters.minPriceCents : min, maxPriceCents: forStores ? filters.maxPriceCents : max });
  };

  const clearAll = () => {
    setDraft({ ...NO_FILTERS, categoryId: hideCategory ? filters.categoryId : null });
    setMinText('');
    setMaxText('');
  };

  return (
    <BottomSheet
      footer={
        <>
          <Button label={t('filters.apply')} onPress={apply} size="lg" testID="filters.apply" />
          <Button label={t('filters.clear')} onPress={clearAll} testID="filters.clear" variant="text" />
        </>
      }
      hideClose={false}
      onClose={onClose}
      testID="filters.sheet"
      title={t('filters.title')}
      visible={visible}
    >
      {!hideCategory && categories.length > 0 ? (
        <Group title={t('filters.category')}>
          <View style={styles.chips}>
            {categories.map((c) => (
              <Chip key={c.id} label={c.name} onPress={() => setDraft((d) => ({ ...d, categoryId: d.categoryId === c.id ? null : c.id }))} selected={draft.categoryId === c.id} testID={`filters.category-${c.id}`} />
            ))}
          </View>
        </Group>
      ) : null}

      {!forStores ? (
        <Group title={t('filters.price')}>
          <View style={styles.chips}>
            {PRICE_PRESETS.map((preset) => {
              const selected = min === preset.min && max === preset.max;
              return (
                <Chip
                  key={preset.id}
                  label={t(PRESET_LABELS[preset.id] as MessageKey)}
                  onPress={() => {
                    setMinText(selected ? '' : centsToField(preset.min));
                    setMaxText(selected ? '' : centsToField(preset.max));
                  }}
                  selected={selected}
                  testID={`filters.preset-${preset.id}`}
                />
              );
            })}
          </View>
          <View style={styles.priceRow}>
            <View style={styles.flex}>
              <TextField error={invalid ? t('filters.priceError') : undefined} keyboardType="decimal-pad" label={t('filters.priceMin')} onChangeText={setMinText} placeholder="R$ 0,00" testID="filters.price-min" value={minText} />
            </View>
            <View style={styles.flex}>
              <TextField keyboardType="decimal-pad" label={t('filters.priceMax')} onChangeText={setMaxText} placeholder="R$ 0,00" testID="filters.price-max" value={maxText} />
            </View>
          </View>
        </Group>
      ) : null}

      {!forStores ? (
        <Group title={t('filters.discount')}>
          <SwitchRow label={t('filters.discountOnly')} onChange={(v) => setDraft((d) => ({ ...d, promoOnly: v, minDiscountPct: v ? d.minDiscountPct : null }))} testID="filters.discount-only" value={draft.promoOnly || draft.minDiscountPct !== null} />
          <View style={styles.chips}>
            {DISCOUNTS.map((pct) => (
              <Chip key={pct} label={t('filters.discountMin', { pct })} onPress={() => setDraft((d) => ({ ...d, promoOnly: true, minDiscountPct: d.minDiscountPct === pct ? null : pct }))} selected={draft.minDiscountPct === pct} testID={`filters.discount-${pct}`} />
            ))}
          </View>
        </Group>
      ) : null}

      <Group title={t('filters.distance')}>
        <View style={styles.chips}>
          {DISTANCES_KM.map((km) => (
            <Chip key={km} label={t('filters.distanceKm', { km })} onPress={() => setDraft((d) => ({ ...d, maxDistanceKm: d.maxDistanceKm === km ? null : km }))} selected={draft.maxDistanceKm === km} testID={`filters.distance-${km}`} />
          ))}
        </View>
      </Group>

      {showRating || draft.minRating !== null ? (
        <Group title={t('filters.rating')}>
          <View style={styles.chips}>
            {RATINGS.map((n) => (
              <Chip key={n} label={t('filters.ratingN', { n })} onPress={() => setDraft((d) => ({ ...d, minRating: d.minRating === n ? null : n }))} selected={draft.minRating === n} testID={`filters.rating-${n}`} />
            ))}
          </View>
        </Group>
      ) : null}

      <SwitchRow label={t('filters.openNow')} onChange={(v) => setDraft((d) => ({ ...d, openNow: v }))} testID="filters.open-now" value={draft.openNow} />
      {showFreeDelivery || draft.freeShipping ? <SwitchRow label={t('filters.freeDelivery')} onChange={(v) => setDraft((d) => ({ ...d, freeShipping: v }))} testID="filters.free-delivery" value={draft.freeShipping} /> : null}
      <SwitchRow label={t('filters.acceptsExchange')} onChange={(v) => setDraft((d) => ({ ...d, acceptsExchange: v }))} testID="filters.accepts-exchange" value={draft.acceptsExchange} />
    </BottomSheet>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" variant="bodyStrong">
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Chip de escolha (§3.1): 40 visível, alvo de 48; selecionado = fundo + borda 2 + check (não só cor). */
export function Chip({ label, selected, onPress, testID }: { label: string; selected: boolean; onPress: () => void; testID?: string }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      hitSlop={theme.space[1]}
      onPress={() => {
        void haptic('selection');
        onPress();
      }}
      style={[styles.chip, selected && styles.chipSelected]}
      testID={testID}
    >
      {selected ? <Check color={theme.color.text.brand} size={theme.size.iconSm} weight="bold" /> : null}
      <Text color={selected ? 'brand' : 'primary'} variant="bodyStrong">
        {label}
      </Text>
    </Pressable>
  );
}

function SwitchRow({ label, value, onChange, testID }: { label: string; value: boolean; onChange: (v: boolean) => void; testID: string }) {
  return (
    <View style={styles.switchRow}>
      <Text style={styles.flex}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        onValueChange={(v) => {
          void haptic('selection');
          onChange(v);
        }}
        thumbColor={theme.color.surface.card}
        trackColor={{ false: theme.color.border.strong, true: theme.color.action.primary }}
        testID={testID}
        value={value}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: theme.space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.space[2] },
  priceRow: { flexDirection: 'row', gap: theme.space[3] },
  flex: { flex: 1 },
  chip: { minHeight: theme.size.controlSm, flexDirection: 'row', alignItems: 'center', gap: theme.space[1], paddingHorizontal: theme.space[4], borderRadius: theme.radius.full, backgroundColor: theme.color.surface.sunken, borderWidth: theme.borderWidth.strong, borderColor: 'transparent' },
  chipSelected: { backgroundColor: theme.color.surface.brandSubtle, borderColor: theme.color.border.focus },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: theme.space[3], minHeight: theme.size.touchMin },
});
