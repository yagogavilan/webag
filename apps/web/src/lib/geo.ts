/** Coordenadas digitadas e leitura do aparelho, usadas pelo admin e pelo cadastro do lojista (WB-421). */
export interface Point {
  lat: number;
  lng: number;
}

/** Aceita ponto ou vírgula decimal. `null` = não é um número dentro do limite. */
export function parseCoordinate(text: string, limit: 90 | 180): number | null {
  const clean = text.trim().replace(',', '.');
  if (!/^-?\d{1,3}(\.\d+)?$/.test(clean)) return null;
  const value = Number(clean);
  return Math.abs(value) <= limit ? value : null;
}

/** "lat, lon" colado num campo só (como o mapa copia). Exige casas decimais nos dois para não confundir com a vírgula decimal. */
export function splitPair(text: string): [string, string] | null {
  const match = /^\s*(-?\d+\.\d+)\s*[,;\s]\s*(-?\d+\.\d+)\s*$/.exec(text) ?? /^\s*(-?\d+,\d+)\s*(?:;\s*|,\s+|\s+)(-?\d+,\d+)\s*$/.exec(text);
  return match ? [match[1]!, match[2]!] : null;
}

/** Link de conferência (leva só as coordenadas, nenhum dado da loja). */
export const osmHref = (lat: number, lng: number): string => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`;

/** Posição do aparelho, só quando a pessoa toca no botão. Precisa de `Permissions-Policy: geolocation=(self)` na rota. */
export function readPosition(): Promise<Point> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      reject(new Error('unsupported'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      (error) => reject(error),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 },
    );
  });
}

/** `fallback` = o que fazer sem a localização do aparelho (ex.: "digite os números"). */
export function geolocationErrorText(error: unknown, fallback: string): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? (error as { code: number }).code : 0;
  if (code === 1) return `O navegador não liberou a localização. Permita no cadeado ao lado do endereço da página ou ${fallback}.`;
  return `Não conseguimos ler a localização agora. Tente de novo ou ${fallback}.`;
}
