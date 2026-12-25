export const APP_PLATFORMS = ['android', 'ios'] as const;
export type AppPlatform = (typeof APP_PLATFORMS)[number];

export type Version = readonly [number, number, number];

/** `1`, `1.2` ou `1.2.3` (partes até 9999); qualquer outra coisa é nula. */
export function parseVersion(text: string): Version | null {
  const match = /^(\d{1,4})(?:\.(\d{1,4}))?(?:\.(\d{1,4}))?$/.exec(text.trim());
  return match ? [Number(match[1]), Number(match[2] ?? 0), Number(match[3] ?? 0)] : null;
}

/** Negativo se `a` é anterior a `b`; zero se iguais. Numérico por parte (1.10.0 é posterior a 1.9.0). */
export function compareVersions(a: Version, b: Version): number {
  for (let i = 0; i < 3; i += 1) if (a[i] !== b[i]) return a[i]! - b[i]!;
  return 0;
}
