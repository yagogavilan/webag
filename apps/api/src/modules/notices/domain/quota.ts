/** RN-T17/T18: os três limites valem juntos; 1 aviso = 1 unidade; 0 desliga. */
export interface Limits {
  perDay: number;
  perWeek: number;
  perMonth: number;
}
export interface Usage {
  day: number;
  week: number;
  month: number;
}
export type QuotaWindow = 'day' | 'week' | 'month';
/** Por que o push está ou não disponível para a loja. */
export type PushState = 'available' | 'disabled' | 'zero_limit' | 'limit_reached';

export function exhaustedWindows(limits: Limits, usage: Usage): QuotaWindow[] {
  const out: QuotaWindow[] = [];
  if (usage.day >= limits.perDay) out.push('day');
  if (usage.week >= limits.perWeek) out.push('week');
  if (usage.month >= limits.perMonth) out.push('month');
  return out;
}

export function pushState(enabled: boolean, limits: Limits, usage: Usage): PushState {
  if (!enabled) return 'disabled';
  if (limits.perDay === 0 || limits.perWeek === 0 || limits.perMonth === 0) return 'zero_limit';
  return exhaustedWindows(limits, usage).length > 0 ? 'limit_reached' : 'available';
}

/** RN-T17: dia <= semana <= mês. Devolve o campo errado, se houver. */
export function invalidLimitField(limits: Limits): { field: 'perDay' | 'perWeek'; message: string } | null {
  if (limits.perDay > limits.perWeek) return { field: 'perDay', message: 'O limite por dia não pode ser maior que o da semana.' };
  if (limits.perWeek > limits.perMonth) return { field: 'perWeek', message: 'O limite por semana não pode ser maior que o do mês.' };
  return null;
}
