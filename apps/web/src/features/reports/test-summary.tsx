'use client';

import { DownloadSimple } from '@phosphor-icons/react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Badge, Banner, Button, ErrorState, SkeletonRows, cx, ui, useToast } from '@/components/ui';
import k from '@/components/panel/kit.module.css';
import { campaignKeys, testSummaryApi, type TestSummaryRow } from '@/lib/api/admin-campaigns';
import { saveBlob } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { formatCents } from '@/lib/format';
import { tid } from '@/lib/testid';
import { useOnline } from '@/lib/use-online';

const T = (id: string) => tid('teste', id);
const cancelled = (row: TestSummaryRow): number => row.cancelledByCustomer + row.cancelledByStore + row.cancelledBySystem + row.cancelledByAdmin;
const COLUMNS: { label: string; value: (row: TestSummaryRow) => string }[] = [
  { label: 'Pedidos', value: (r) => String(r.orders) },
  { label: 'Aceitos', value: (r) => String(r.accepted) },
  { label: 'Concluídos', value: (r) => String(r.delivered) },
  { label: 'Recusados', value: (r) => String(r.refused) },
  { label: 'Cancelados', value: (r) => `${cancelled(r)}${cancelled(r) ? ` (cliente ${r.cancelledByCustomer}, loja ${r.cancelledByStore}, sistema ${r.cancelledBySystem}, admin ${r.cancelledByAdmin})` : ''}` },
  { label: 'Não compareceu', value: (r) => String(r.noShows) },
  { label: 'Comissão (simulada)', value: (r) => formatCents(r.simulatedCommission.amount) },
  { label: 'Seguidores', value: (r) => String(r.followers) },
  { label: 'Avisos enviados', value: (r) => String(r.noticesSent) },
  { label: 'Clientes com 2 ou mais pedidos', value: (r) => String(r.repeatCustomers) },
];

/** WB-405: os números do teste por loja, sem dado pessoal de cliente. Usa o período da tela; cidade, loja e categoria não filtram. */
export function TestSummary({ from, to }: { from: string; to: string }) {
  const online = useOnline();
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const query = useQuery({ queryKey: campaignKeys.testSummary(from, to), queryFn: () => testSummaryApi.get(from, to) });
  const data = query.data;

  async function exportCsv() {
    setExporting(true);
    setExportError(null);
    try {
      const { blob } = await testSummaryApi.export(from, to);
      saveBlob(blob, `teste-webag-${from}-a-${to}.csv`);
      toast.show('Arquivo pronto.');
    } catch (error) {
      setExportError(error instanceof ApiError && error.isNetwork ? 'Conecte-se para exportar.' : 'Não foi possível exportar agora. Tente de novo.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <section aria-labelledby="test-title" className={k.card} data-testid={T('section')}>
      <div className={k.row}>
        <h2 id="test-title" className="wb-text-title2" style={{ margin: 0 }}>Teste por loja</h2>
        <Button variant="secondary" size="sm" icon={<DownloadSimple size={20} aria-hidden="true" />} loading={exporting} loadingLabel="Preparando…" disabled={!data || data.data.length === 0 || !online} onClick={() => void exportCsv()} data-testid={T('export')}>Exportar CSV do teste</Button>
      </div>
      <div>
        <Badge tone="warning">Comissão simulada, não cobrada</Badge>
      </div>
      {exportError ? <Banner tone="danger">{exportError}</Banner> : null}
      {query.isPending ? (
        <SkeletonRows rows={2} height={40} label="Carregando os números do teste" />
      ) : !data ? (
        <ErrorState offline={!online || (query.error instanceof ApiError && query.error.isNetwork)} onRetry={() => void query.refetch()} title="Não conseguimos carregar os números do teste" testId={T('error')} />
      ) : data.data.length === 0 ? (
        <p className="wb-text-body" style={{ margin: 0 }} data-testid={T('empty')}>Sem pedidos no período.</p>
      ) : (
        <>
          {data.totals.orders === 0 ? <p className="wb-text-body" style={{ margin: 0 }} data-testid={T('empty')}>Sem pedidos no período.</p> : null}
          <div className={ui.tableWrap} style={{ overflowX: 'auto' }}>
            <table className={ui.table} data-testid={T('table')}>
              <caption className={ui.srOnly}>Números do teste por loja</caption>
              <thead>
                <tr>
                  <th>Loja</th>
                  {COLUMNS.map((c) => <th key={c.label}>{c.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {data.data.map((row) => (
                  <tr key={row.storeId ?? row.storeName}>
                    <td data-primary>{row.storeName ?? 'Loja'}</td>
                    {COLUMNS.map((c) => <td key={c.label} data-label={c.label} className={ui.mono}>{c.value(row)}</td>)}
                  </tr>
                ))}
                <tr data-testid={T('totals')}>
                  <td data-primary className={cx('wb-text-body-strong')}>Total</td>
                  {COLUMNS.map((c) => <td key={c.label} data-label={c.label} className={ui.mono}>{c.value(data.totals)}</td>)}
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
