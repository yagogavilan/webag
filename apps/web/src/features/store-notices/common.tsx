import { CheckCircle, Prohibit, WarningCircle } from '@phosphor-icons/react';
import { Badge } from '@/components/ui';
import type { NoticeLimitChange, NoticePushState, NoticeStatus } from '@/lib/api/admin-campaigns';

export interface Limits {
  perDay: number;
  perWeek: number;
  perMonth: number;
}

export type LimitKey = keyof Limits;
export const LIMIT_FIELDS: { key: LimitKey; label: string }[] = [
  { key: 'perDay', label: 'Por dia' },
  { key: 'perWeek', label: 'Por semana' },
  { key: 'perMonth', label: 'Por mês' },
];

export type LimitDraft = Record<LimitKey, string>;
export const draftOf = (limits: Limits): LimitDraft => ({ perDay: String(limits.perDay), perWeek: String(limits.perWeek), perMonth: String(limits.perMonth) });

/** WB-419 C3: inteiros de 0 a 999 e dia <= semana <= mês; o erro fica no campo. */
export function limitErrors(draft: LimitDraft): Partial<Record<LimitKey, string>> {
  const errors: Partial<Record<LimitKey, string>> = {};
  for (const { key } of LIMIT_FIELDS) if (!/^\d{1,3}$/.test(draft[key].trim())) errors[key] = 'Use um número inteiro de 0 a 999.';
  if (!errors.perDay && !errors.perWeek && Number(draft.perDay) > Number(draft.perWeek)) errors.perDay = 'O limite por dia não pode ser maior que o da semana.';
  if (!errors.perWeek && !errors.perMonth && Number(draft.perWeek) > Number(draft.perMonth)) errors.perWeek = 'O limite por semana não pode ser maior que o do mês.';
  return errors;
}

export const limitsOf = (draft: LimitDraft): Limits => ({ perDay: Number(draft.perDay), perWeek: Number(draft.perWeek), perMonth: Number(draft.perMonth) });

const STATE: Record<NoticePushState, { label: string; tone: 'success' | 'warning' | 'neutral' | 'danger'; Icon: typeof CheckCircle }> = {
  available: { label: 'Pode enviar', tone: 'success', Icon: CheckCircle },
  limit_reached: { label: 'Limite atingido', tone: 'warning', Icon: WarningCircle },
  disabled: { label: 'Envio desligado', tone: 'neutral', Icon: Prohibit },
  zero_limit: { label: 'Limite zero', tone: 'danger', Icon: WarningCircle },
};

/** Situação sempre em ícone e texto, nunca só cor. */
export function NoticeState({ state, testId }: { state: NoticePushState; testId?: string }) {
  const { label, tone, Icon } = STATE[state];
  return (
    <Badge tone={tone} icon={<Icon size={16} weight="fill" aria-hidden="true" />} testId={testId}>
      {label}
    </Badge>
  );
}

export function sendStatusLabel(send: { status: NoticeStatus; recipients: number; removedAt: string | null; removedBy: string | null }): string {
  const base =
    send.status === 'sent'
      ? `Recebida por ${send.recipients}`
      : send.status === 'sending'
        ? 'Enviando'
        : send.status === 'scheduled'
          ? 'Agendada'
          : send.status === 'page_only'
            ? 'Só na página da loja'
            : send.status === 'cancelled'
              ? 'Cancelada, não contou'
              : 'Não saiu, não contou';
  if (!send.removedAt) return base;
  return `${base} · ${send.removedBy === 'admin' ? 'removida pelo Webag' : 'apagada pela loja'}`;
}

const WHAT: Record<string, string> = { enabled: 'Envio', perDay: 'Por dia', perWeek: 'Por semana', perMonth: 'Por mês' };
const show = (value: unknown): string => (value === true ? 'Ligado' : value === false ? 'Desligado' : value === undefined || value === null ? '-' : String(value));

export interface ChangeRow {
  key: string;
  at: string;
  who: string;
  what: string;
  before: string;
  after: string;
  reason: string | null;
}

/** Cada campo alterado vira uma linha (quem, quando, o que, antes e depois). */
export function changeRows(changes: NoticeLimitChange[]): ChangeRow[] {
  return changes.flatMap((change, index) => {
    const before = (change.before ?? {}) as Record<string, unknown>;
    const after = (change.after ?? {}) as Record<string, unknown>;
    return Object.keys(WHAT)
      .filter((key) => key in after && before[key] !== after[key])
      .map((key) => ({ key: `${index}-${key}`, at: change.at, who: change.actorName ?? 'Sistema', what: WHAT[key]!, before: show(before[key]), after: show(after[key]), reason: change.reason }));
  });
}
