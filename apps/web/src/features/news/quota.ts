import type { NoticeQuota } from '@/lib/api/store-notices';

export type WindowId = 'day' | 'week' | 'month';
export const WINDOWS: { id: WindowId; label: string; of: string }[] = [
  { id: 'day', label: 'Hoje', of: 'de hoje' },
  { id: 'week', label: 'Esta semana', of: 'da semana' },
  { id: 'month', label: 'Este mês', of: 'do mês' },
];

const spDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
const shortDay = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' });

/** Dia de calendário de São Paulo ("2026-12-25"). */
export const dayInSaoPaulo = (instant: number | string): string => spDay.format(new Date(instant));

/** "amanhã", "hoje" ou "em 28/12": quando a janela libera. */
export function releaseLabel(releasesAt: string, now: number): string {
  const day = dayInSaoPaulo(releasesAt);
  if (day === dayInSaoPaulo(now)) return 'hoje';
  if (day === dayInSaoPaulo(now + 86_400_000)) return 'amanhã';
  return `em ${shortDay.format(new Date(releasesAt))}`;
}

const full = (window: { used: number; limit: number }): boolean => window.used >= window.limit;

/** Janelas cheias (vazio = sobra envio em todas). */
export const exhausted = (quota: NoticeQuota): WindowId[] => WINDOWS.map((w) => w.id).filter((id) => full(quota[id]));

/** Texto de estado de um contador: nunca diz "livre" se outra janela está cheia. */
export function windowStatus(quota: NoticeQuota, id: WindowId, now: number): string {
  const window = quota[id];
  const meta = WINDOWS.find((w) => w.id === id)!;
  if (full(window)) return `Limite ${meta.of} atingido. Libera ${releaseLabel(window.releasesAt, now)}`;
  const blocker = exhausted(quota)[0];
  if (blocker) return `Parado: limite ${WINDOWS.find((w) => w.id === blocker)!.of} atingido`;
  const left = window.limit - window.used;
  return left === 1 ? '1 envio livre' : `${left} envios livres`;
}

/** Com mais de uma janela cheia, a mensagem cita a que libera mais tarde. */
export function blockedMessage(quota: NoticeQuota, now: number): string | null {
  const last = exhausted(quota)
    .map((id) => ({ id, window: quota[id] }))
    .sort((a, b) => Date.parse(b.window.releasesAt) - Date.parse(a.window.releasesAt))[0];
  if (!last) return null;
  const meta = WINDOWS.find((w) => w.id === last.id)!;
  return `Limite ${meta.of} atingido (${last.window.used} de ${last.window.limit}). Libera ${releaseLabel(last.window.releasesAt, now)}. Seu texto fica guardado.`;
}

export const clientsLabel = (n: number): string => `${n} ${n === 1 ? 'cliente' : 'clientes'}`;
