import { TextField } from '@/components/ui';
import k from '@/components/panel/kit.module.css';
import { LIMIT_FIELDS, type LimitDraft, type LimitKey } from './common';

/** Três campos de limite (dia, semana, mês) com o erro no próprio campo. */
export function LimitFields({ draft, errors, onChange, disabled, testId }: { draft: LimitDraft; errors: Partial<Record<LimitKey, string>>; onChange: (next: LimitDraft) => void; disabled: boolean; testId: (key: LimitKey) => string }) {
  return (
    <div className={k.grid2}>
      {LIMIT_FIELDS.map(({ key, label }) => (
        <TextField key={key} label={label} inputMode="numeric" autoComplete="off" value={draft[key]} disabled={disabled} onChange={(e) => onChange({ ...draft, [key]: e.target.value.slice(0, 4) })} error={errors[key]} data-testid={testId(key)} />
      ))}
    </div>
  );
}
