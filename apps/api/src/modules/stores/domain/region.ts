/** Centro de Francisco Morato (referência da região atendida, brief §1). */
export const REGION_CENTER = { lat: -23.2817, lng: -46.7447 } as const;

/** Distância em km entre dois pontos (haversine; precisão de sobra para uma conferência de região). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (deg: number): number => (deg * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** WB-421 C4: ponto informado à mão (lojista ou admin) precisa estar na região; pega sinal trocado e latitude/longitude invertidas. */
export const isInRegion = (point: { lat: number; lng: number }, radiusKm: number): boolean => distanceKm(REGION_CENTER, point) <= radiusKm;
