'use client';

import { DownloadSimple, Wallet } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { PageHeader } from '@/components/panel/page-header';
import { useSession } from '@/components/panel/session-context';
import { Badge, Banner, Button, EmptyState, ErrorState, NoAccessState, SkeletonRows, TextField, cx, ui } from '@/components/ui';
import k from '@/components/panel/kit.module.css';
import { adminDirectApi, adminDirectKeys, type AdminCommissionReport } from '@/lib/api/admin-direct';
import { saveBlob } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { PERIOD_LABEL, periodOf, type PeriodId } from '@/lib/api/finance';
import { formatCents } from '@/lib/format';
import { asRoute } from '@/lib/routes';
import { tid } from '@/lib/testid';
import { useOnline } from '@/lib/use-online';

const T = (id: string) => tid('financeiro-admin', id);
type Preset = PeriodId | 'custom';

/** Célula segura para planilha: aspas escapadas e prefixo contra fórmula. */
const cell = (value: string | number): string => {
  const text = String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
};
const reais = (cents: number): string => (cents / 100).toFixed(2).replace('.', ',');

/** WB-417 C5: cada linha diz se a comissão é simulada ou real, e não há linha de total somando as duas. */
export function commissionCsv(report: AdminCommissionReport): string {
  const lines = report.data.flatMap((row) =>
    (['simulated', 'real'] as const)
      .filter((kind) => row[kind].orders > 0)
      .map((kind) => [cell(row.storeName), kind === 'simulated' ? 'simulada' : 'real', row[kind].orders, reais(row[kind].sales.amount), reais(row[kind].commission.amount)].join(';')),
  );
  return `\uFEFF${['loja;comissao_tipo;pedidos_entregues;vendas;comissao', ...lines].join('\r\n')}\r\n`;
}

/** WB-417 C3: comissão por loja, simulada e real lado a lado e nunca somadas. Só pedidos entregues. */
export function CommissionReportPage() {
  const { canView } = useSession();
  const online = useOnline();
  const [preset, setPreset] = useState<Preset>('30d');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const allowed = canView('financeiro');
  const period = preset === 'custom' ? custom : periodOf(preset);
  const invalid = preset === 'custom' && Boolean(custom.from && custom.to && custom.from > custom.to);
  const valid = Boolean(period.from && period.to && !invalid);
  const query = useQuery({ queryKey: adminDirectKeys.commissions(period.from, period.to), queryFn: () => adminDirectApi.commissions(period.from, period.to), enabled: allowed && valid });
  if (!allowed) return <NoAccessState />;
  const data = query.data;
  const empty = data ? data.totals.simulated.orders === 0 && data.totals.real.orders === 0 : false;

  return (
    <div className={k.page}>
      <PageHeader
        title="Financeiro"
        description="Comissão por loja nos pedidos entregues. A simulada é calculada e nunca cobrada."
        action={
          <Button
            variant="secondary"
            icon={<DownloadSimple size={20} aria-hidden="true" />}
            disabled={!data || empty}
            onClick={() => data && saveBlob(new Blob([commissionCsv(data)], { type: 'text/csv;charset=utf-8' }), `comissao-${period.from}-a-${period.to}.csv`)}
            data-testid={T('export')}
          >
            Exportar CSV
          </Button>
        }
      />
      <div className={k.actions} role="group" aria-label="Período">
        {(['today', '7d', '30d', 'month'] as const).map((id) => (
          <button key={id} type="button" className={cx(ui.chip, 'wb-text-body')} aria-pressed={preset === id} onClick={() => setPreset(id)} data-testid={T(`period-${id}`)}>{PERIOD_LABEL[id]}</button>
        ))}
        <button type="button" className={cx(ui.chip, 'wb-text-body')} aria-pressed={preset === 'custom'} onClick={() => setPreset('custom')} data-testid={T('period-custom')}>Outro período</button>
      </div>
      {preset === 'custom' ? (
        <div className={k.grid2}>
          <TextField label="De" type="date" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} data-testid={T('from')} />
          <TextField label="Até" type="date" value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} error={invalid ? 'O fim precisa ser depois do início.' : undefined} data-testid={T('to')} />
        </div>
      ) : null}

      {!valid ? (
        <p className={k.muted}>Escolha o período para ver os números.</p>
      ) : query.isPending ? (
        <SkeletonRows rows={3} height={96} label="Carregando a comissão" />
      ) : !data ? (
        <ErrorState offline={!online || (query.error instanceof ApiError && query.error.isNetwork)} onRetry={() => void query.refetch()} testId={T('error')} />
      ) : (
        <>
          <ul className={k.kpis} aria-label="Comissão no período">
            <li className={k.kpi} data-testid={T('kpi-simulated')}>
              <span className="wb-text-caption">Comissão no período</span>
              <p className={k.kpiValue}>{formatCents(data.totals.simulated.commission.amount)}</p>
              <Badge tone="warning">Simulada, não cobrada</Badge>
              <span className={cx('wb-text-caption', k.muted)}>{data.totals.simulated.orders} pedidos · vendas {formatCents(data.totals.simulated.sales.amount)}</span>
            </li>
            <li className={k.kpi} data-testid={T('kpi-real')}>
              <span className="wb-text-caption">Comissão real (cobrada)</span>
              <p className={k.kpiValue}>{formatCents(data.totals.real.commission.amount)}</p>
              <Badge tone="neutral">Com pagamento no app</Badge>
              <span className={cx('wb-text-caption', k.muted)}>{data.totals.real.orders} pedidos · vendas {formatCents(data.totals.real.sales.amount)}</span>
            </li>
          </ul>
          {!online ? <Banner tone="warning" offline>Sem conexão. Os números mostrados podem estar desatualizados.</Banner> : null}
          {empty ? (
            <EmptyState icon={Wallet} title="Sem comissão no período" text="A comissão aparece quando um pedido é entregue." testId={T('empty')} />
          ) : (
            <div className={ui.tableWrap}>
              <table className={ui.table} data-testid={T('table')}>
                <caption className={ui.srOnly}>Comissão por loja</caption>
                <thead>
                  <tr><th>Loja</th><th>Pedidos</th><th>Vendas</th><th>Comissão simulada</th><th>Comissão real</th><th>Pedidos da loja</th></tr>
                </thead>
                <tbody>
                  {data.data.map((row) => (
                    <tr key={row.storeId} data-testid={T(`row-${row.storeId}`)}>
                      <td data-primary><span className="wb-text-body-strong">{row.storeName}</span></td>
                      <td data-label="Pedidos">{row.simulated.orders + row.real.orders}</td>
                      <td data-label="Vendas" className={ui.mono}>{formatCents(row.simulated.sales.amount + row.real.sales.amount)}</td>
                      <td data-label="Comissão simulada" className={ui.mono}>{formatCents(row.simulated.commission.amount)}</td>
                      <td data-label="Comissão real" className={ui.mono}>{formatCents(row.real.commission.amount)}</td>
                      <td data-label="Pedidos da loja">
                        <Link href={asRoute(`/admin/pedidos?storeId=${row.storeId}`)} className="wb-text-body-strong">Ver pedidos</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
