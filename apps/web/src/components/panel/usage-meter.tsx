import { cx } from '@/components/ui';
import s from './usage-meter.module.css';

/** Usado x limite de envios. O texto diz tudo; a barra é só reforço visual e fica fora do leitor de tela. */
export function UsageMeter({ used, limit, testId }: { used: number; limit: number; testId?: string }) {
  const full = limit > 0 && used >= limit;
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <span className={s.meter} data-testid={testId}>
      <span className={cx('wb-text-body-strong', s.value)}>
        {used} de {limit} usados
      </span>
      <span className={s.track} aria-hidden="true">
        <span className={cx(s.fill, full && s.full)} style={{ display: 'block', width: `${pct}%` }} />
      </span>
    </span>
  );
}
