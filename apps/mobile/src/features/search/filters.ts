import type { SearchProductsParams, SearchStoresParams } from '@webag/shared';
import { t } from '../../i18n';
import { formatMoney } from '../../lib/format';

/** Filtros (D7, spec v1.2 §2): categoria, preço, desconto, distância, avaliação, abertas agora, entrega grátis e aceita troca. */
export interface Filters {
  /** Várias categorias em OU (contrato 0.8.0, `categoryIds`), até `MAX_CATEGORIES`. */
  categoryIds: readonly string[];
  minPriceCents: number | null;
  maxPriceCents: number | null;
  maxDistanceKm: number | null;
  minRating: number | null;
  freeShipping: boolean;
  acceptsExchange: boolean;
  /** Só produtos com promoção vigente. `minDiscountPct` já implica isto na API. */
  promoOnly: boolean;
  minDiscountPct: number | null;
  openNow: boolean;
}

export const NO_FILTERS: Filters = {
  categoryIds: [],
  minPriceCents: null,
  maxPriceCents: null,
  maxDistanceKm: null,
  minRating: null,
  freeShipping: false,
  acceptsExchange: false,
  promoOnly: false,
  minDiscountPct: null,
  openNow: false,
};

/** Teto do contrato para `categoryIds` (acima disso a API responde 400). */
export const MAX_CATEGORIES = 20;

/** Marca ou desmarca uma categoria; no teto, marcar mais uma não faz nada. */
export function toggleCategory(ids: readonly string[], id: string): readonly string[] {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  return ids.length >= MAX_CATEGORIES ? ids : [...ids, id];
}

export const DISTANCES_KM = [1, 3, 5, 10] as const;
export const RATINGS = [3, 4] as const;
export const DISCOUNTS = [10, 20, 30] as const;
/** Faixas prontas de preço (centavos); os campos Mínimo e Máximo continuam para o resto. */
export const PRICE_PRESETS: readonly { id: string; min: number | null; max: number | null }[] = [
  { id: 'upto-50', min: null, max: 5_000 },
  { id: '50-100', min: 5_000, max: 10_000 },
  { id: '100-200', min: 10_000, max: 20_000 },
  { id: 'over-200', min: 20_000, max: null },
];

export type ProductSort = NonNullable<SearchProductsParams['sort']>;
export type StoreSort = NonNullable<SearchStoresParams['sort']>;

export const PRODUCT_SORTS: readonly ProductSort[] = ['relevance', 'discount', 'price_asc', 'rating', 'distance'];
export const STORE_SORTS: readonly StoreSort[] = ['relevance', 'discount', 'distance', 'rating', 'fee'];

export function sortLabel(sort: ProductSort | StoreSort): string {
  switch (sort) {
    case 'price_asc':
      return t('results.sortPrice');
    case 'distance':
      return t('results.sortDistance');
    case 'rating':
      return t('results.sortRating');
    case 'discount':
      return t('results.sortDiscount');
    case 'fee':
      return t('results.sortFee');
    default:
      return t('results.sortRelevance');
  }
}

export const hasFilters = (f: Filters): boolean => activeFilterCount(f) > 0;

export interface CountOptions {
  withCategory?: boolean;
}

export function activeFilterCount(f: Filters, opts: CountOptions = {}): number {
  const { withCategory = true } = opts;
  const others = [
    f.minPriceCents !== null || f.maxPriceCents !== null,
    f.promoOnly || f.minDiscountPct !== null,
    f.openNow,
    f.maxDistanceKm !== null,
    f.minRating !== null,
    f.freeShipping,
    f.acceptsExchange,
  ].filter(Boolean).length;
  // cada categoria marcada é um filtro (e um chip) à parte
  return others + (withCategory ? f.categoryIds.length : 0);
}

interface Position {
  lat: number;
  lng: number;
}

type Common = { q?: string; categoryIds?: string[]; maxDistanceKm?: number; minRating?: number; freeShipping?: 'true'; acceptsExchange?: 'true'; openNow?: 'true' };

function common(f: Filters, q: string | undefined): Common {
  return {
    ...(q ? { q } : {}),
    ...(f.categoryIds.length > 0 ? { categoryIds: [...f.categoryIds] } : {}),
    ...(f.maxDistanceKm !== null ? { maxDistanceKm: f.maxDistanceKm } : {}),
    ...(f.minRating !== null ? { minRating: f.minRating } : {}),
    ...(f.freeShipping ? { freeShipping: 'true' as const } : {}),
    ...(f.acceptsExchange ? { acceptsExchange: 'true' as const } : {}),
    ...(f.openNow ? { openNow: 'true' as const } : {}),
  };
}

/** Preço e desconto: na aba Lojas, ficam as lojas com ao menos um produto que atende (spec v1.2 §2). */
function productCriteria(f: Filters) {
  return {
    ...(f.minPriceCents !== null ? { minPriceCents: f.minPriceCents } : {}),
    ...(f.maxPriceCents !== null ? { maxPriceCents: f.maxPriceCents } : {}),
    ...(f.promoOnly ? { promoOnly: 'true' as const } : {}),
    ...(f.minDiscountPct !== null ? { minDiscountPct: f.minDiscountPct } : {}),
  };
}

export function toProductParams(p: Position, f: Filters, q: string | undefined, sort: ProductSort, cursor?: string): SearchProductsParams {
  return { lat: p.lat, lng: p.lng, ...common(f, q), ...productCriteria(f), sort, limit: 20, ...(cursor ? { cursor } : {}) };
}

export function toStoreParams(p: Position, f: Filters, q: string | undefined, sort: StoreSort, cursor?: string): SearchStoresParams {
  return { lat: p.lat, lng: p.lng, ...common(f, q), ...productCriteria(f), sort, limit: 20, ...(cursor ? { cursor } : {}) };
}

/** "12,50" ou "12" em reais -> centavos. Vazio ou inválido: null. */
export function parseMoneyToCents(text: string): number | null {
  const clean = text.replace(/[^\d,]/g, '');
  if (!clean) return null;
  const [whole = '', frac = ''] = clean.split(',');
  const cents = Number(whole || '0') * 100 + Number((frac + '00').slice(0, 2));
  return Number.isFinite(cents) ? cents : null;
}

export const centsToField = (cents: number | null): string => (cents === null ? '' : (cents / 100).toFixed(2).replace('.', ','));

/** Mínimo maior que o máximo: o filtro não aplica (D7 mensagem). */
export const priceRangeInvalid = (min: number | null, max: number | null): boolean => min !== null && max !== null && min > max;

export interface FilterChip {
  id: string;
  label: string;
  remove: (f: Filters) => Filters;
}

/** Chips dos filtros ativos, cada um com o "x" que o remove. A categoria vira chip só fora da tela de categoria. */
export function activeChips(f: Filters, categoryName: (id: string) => string | undefined, opts: CountOptions = {}): FilterChip[] {
  const chips: FilterChip[] = [];
  if (opts.withCategory !== false) {
    for (const id of f.categoryIds) {
      chips.push({ id: `category-${id}`, label: categoryName(id) ?? t('filters.category'), remove: (x) => ({ ...x, categoryIds: x.categoryIds.filter((c) => c !== id) }) });
    }
  }
  if (f.minPriceCents !== null || f.maxPriceCents !== null) {
    const range = f.minPriceCents !== null && f.maxPriceCents !== null ? `${formatMoney(f.minPriceCents)} a ${formatMoney(f.maxPriceCents)}` : f.minPriceCents !== null ? `a partir de ${formatMoney(f.minPriceCents)}` : `até ${formatMoney(f.maxPriceCents ?? 0)}`;
    chips.push({ id: 'price', label: t('filters.chipPrice', { range }), remove: (x) => ({ ...x, minPriceCents: null, maxPriceCents: null }) });
  }
  if (f.promoOnly || f.minDiscountPct !== null) {
    const label = f.minDiscountPct !== null ? t('filters.chipDiscountMin', { pct: f.minDiscountPct }) : t('filters.chipDiscount');
    chips.push({ id: 'discount', label, remove: (x) => ({ ...x, promoOnly: false, minDiscountPct: null }) });
  }
  if (f.openNow) chips.push({ id: 'open', label: t('filters.openNow'), remove: (x) => ({ ...x, openNow: false }) });
  if (f.maxDistanceKm !== null) chips.push({ id: 'distance', label: t('filters.chipDistance', { km: f.maxDistanceKm }), remove: (x) => ({ ...x, maxDistanceKm: null }) });
  if (f.minRating !== null) chips.push({ id: 'rating', label: t('filters.chipRating', { n: f.minRating }), remove: (x) => ({ ...x, minRating: null }) });
  if (f.freeShipping) chips.push({ id: 'free', label: t('filters.freeDelivery'), remove: (x) => ({ ...x, freeShipping: false }) });
  if (f.acceptsExchange) chips.push({ id: 'exchange', label: t('filters.acceptsExchange'), remove: (x) => ({ ...x, acceptsExchange: false }) });
  return chips;
}
