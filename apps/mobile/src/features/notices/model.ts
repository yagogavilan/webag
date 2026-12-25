/** "hoje", "ontem" ou "12/12" para o aviso publicado. Sem Intl (Hermes de aparelho de entrada). */
export function noticeDay(iso: string, now: Date = new Date()): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(now) - day(at)) / 86_400_000);
  if (diff <= 0) return 'hoje';
  if (diff === 1) return 'ontem';
  return shortDate(at);
}

/** "31/01" (data de parede do aparelho). */
export function shortDate(at: Date): string {
  return `${String(at.getDate()).padStart(2, '0')}/${String(at.getMonth() + 1).padStart(2, '0')}`;
}
