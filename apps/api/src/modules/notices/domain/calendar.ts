/** Calendário de São Paulo para os limites de avisos (RN-T17) e a janela de envio (RN-T15). UTC-3 fixo: não há horário de verão desde 2019. */
const OFFSET_MS = 3 * 3_600_000;
const DAY_MS = 86_400_000;

export interface Windows {
  /** `YYYY-MM-DD` em São Paulo. */
  day: string;
  /** Segunda-feira da semana (RN-T17: segunda a domingo). */
  weekStart: string;
  /** Domingo da mesma semana. */
  weekEnd: string;
  monthStart: string;
  monthEnd: string;
}

const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export const spDay = (at: Date): string => isoDay(at.getTime() - OFFSET_MS);

/** Meia-noite de São Paulo do dia `YYYY-MM-DD`, como instante UTC. */
export const spMidnight = (day: string): Date => new Date(Date.parse(`${day}T00:00:00Z`) + OFFSET_MS);

export function windowsOf(at: Date): Windows {
  const local = new Date(at.getTime() - OFFSET_MS);
  const day = isoDay(local.getTime());
  const midnight = Date.parse(`${day}T00:00:00Z`);
  const fromMonday = (local.getUTCDay() + 6) % 7;
  const year = local.getUTCFullYear();
  const month = local.getUTCMonth();
  return {
    day,
    weekStart: isoDay(midnight - fromMonday * DAY_MS),
    weekEnd: isoDay(midnight + (6 - fromMonday) * DAY_MS),
    monthStart: isoDay(Date.UTC(year, month, 1)),
    monthEnd: isoDay(Date.UTC(year, month + 1, 0)),
  };
}

/** Quando cada janela libera (início do próximo dia, semana e mês em São Paulo). */
export function releasesAt(at: Date): { day: Date; week: Date; month: Date } {
  const w = windowsOf(at);
  const after = (day: string): Date => new Date(spMidnight(day).getTime() + DAY_MS);
  return { day: after(w.day), week: after(w.weekEnd), month: after(w.monthEnd) };
}

const minutes = (clock: string): number => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

/**
 * Janela de envio `HH:MM-HH:MM` (início incluído, fim excluído). Dentro dela devolve o próprio instante; fora, a próxima abertura (hoje ou amanhã).
 */
export function nextSendAt(now: Date, window: string): Date {
  const [from = '09:00', to = '20:00'] = window.split('-');
  const day = spDay(now);
  const open = new Date(spMidnight(day).getTime() + minutes(from) * 60_000);
  // "23:59" significa até o fim do dia (senão o último minuto ficaria fora de uma janela de dia inteiro).
  const close = new Date(spMidnight(day).getTime() + (to === '23:59' ? 24 * 60 : minutes(to)) * 60_000);
  if (now >= open && now < close) return now;
  return now < open ? open : new Date(open.getTime() + DAY_MS);
}
