'use client';

import { Clock, DownloadSimple, Wallet } from '@phosphor-icons/react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { PageHeader } from '@/components/panel/page-header';
import { Badge, Banner, Button, EmptyState, ErrorState, SkeletonRows, Tabs, cx, useToast } from '@/components/ui';
import { useMerchant } from '@/features/lojista/store-context';
import { LojistaNoAccess } from '@/features/loja/settings-screen';
import { ApiError } from '@/lib/api/errors';
import { PERIOD_LABEL, financeApi, financeKeys, periodOf, type PeriodId, type Settlement, type StoreFinanceSummary } from '@/lib/api/finance';
import { formatClock, formatCents, formatDateTime } from '@/lib/format';
import { canSeeFinance } from '@/lib/lojista-access';
import { notCounted } from '@/lib/orders/status';
import { asRoute } from '@/lib/routes';
import { ltid } from '@/lib/testid';
import { useOnline } from '@/lib/use-online';
import { SalesChart } from './sales-chart';
import s from './finance.module.css';

const T = (id: string) => ltid('financeiro', id);
type Tab = 'summary' | 'payments' | 'statement';
const money = (m: { amount?: number } | undefined): string => formatCents(m?.amount ?? 0);
const SETTLEMENT_LABEL: Record<Settlement, string> = { direct: 'Vendas do teste', in_app: 'Vendas reais' };
const PAYOUT_LABEL = { pending: 'Pedido em andamento', in_grace: 'Em carência', released: 'Liberado', direct: 'Simulado' } as const;

/** F1: resumo, recebimentos e extrato. Só o dono (RN-13); o funcionário vê "Sem acesso". */
export function FinancePage() {
  const { store: query } = useMerchant();
  const store = query.data;
  if (query.isPending) return <SkeletonRows rows={4} height={96} label="Carregando o financeiro" />;
  if (!store || !canSeeFinance(store)) return <LojistaNoAccess />;
  return <Finance storeId={store.id} direct={Boolean(store.direct)} />;
}

function Finance({ storeId, direct }: { storeId: string; direct: boolean }) {
  const [periodId, setPeriodId] = useState<PeriodId>('30d');
  const [tab, setTab] = useState<Tab>('summary');
  const period = periodOf(periodId);
  return (
    <div className={s.page}>
      <PageHeader title="Financeiro" description={direct ? 'Vendas e comissão do Webag no período de teste. Nada é cobrado.' : 'Vendas, comissão do Webag e o que você recebe.'} />
      <div className={s.periods} role="group" aria-label="Período">
        {(Object.keys(PERIOD_LABEL) as PeriodId[]).map((id) => (
          <button key={id} type="button" className={cx(s.chip, periodId === id && s.chipOn, 'wb-text-body-strong')} aria-pressed={periodId === id} onClick={() => setPeriodId(id)} data-testid={T(`period-${id}`)}>
            {PERIOD_LABEL[id]}
          </button>
        ))}
      </div>
      <Tabs
        label="Financeiro"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: 'summary', label: 'Resumo', testId: T('tab-summary') },
          // Sem pagamento no app não há recebimento nem repasse a acompanhar.
          ...(direct ? [] : [{ id: 'payments' as const, label: 'Recebimentos', testId: T('tab-payments') }]),
          { id: 'statement', label: 'Extrato', testId: T('tab-statement') },
        ]}
      />
      {tab === 'statement' ? <Statement storeId={storeId} period={period} direct={direct} /> : <Summary storeId={storeId} period={period} view={tab} direct={direct} />}
    </div>
  );
}

/** WB-417: a conta dos pedidos de teste entregues, separada de qualquer dinheiro real e nunca somada a ele. */
function SimulatedSummary({ simulated }: { simulated: NonNullable<StoreFinanceSummary['simulated']> }) {
  return (
    <section className={s.page} aria-labelledby="fin-sim" data-testid={T('simulated')}>
      <h2 id="fin-sim" className="wb-text-title2" style={{ margin: 0 }}>{SETTLEMENT_LABEL.direct}</h2>
      <div>
        <Badge tone="warning">Simulada, não cobrada</Badge>
      </div>
      {simulated.orders === 0 ? (
        <p className="wb-text-body" style={{ margin: 0 }} data-testid={T('simulated-empty')}>Sem comissão no período: {money(simulated.commission)}. Ela aparece quando um pedido é entregue.</p>
      ) : null}
      <ul className={s.kpis} aria-label="Resumo das vendas do teste">
        <li className={s.kpi} data-testid={T('kpi-result')}>
          <p className={cx('wb-text-caption-strong', s.kpiLabel)}>Resultado simulado</p>
          <p className={s.kpiValue}>{money(simulated.result)}</p>
          <p className={cx('wb-text-caption', s.kpiNote)}>{simulated.orders} {simulated.orders === 1 ? 'pedido entregue' : 'pedidos entregues'}</p>
        </li>
      </ul>
      <dl className={s.sum}>
        <dt>Vendas (produtos)</dt>
        <dd data-testid={T('sim-gross')}>{money(simulated.gross)}</dd>
        <dt>Entrega da loja</dt>
        <dd data-testid={T('sim-delivery')}>{money(simulated.deliveryFee)}</dd>
        {simulated.refunds?.amount ? (
          <>
            <dt>Devolvido pela loja</dt>
            <dd data-testid={T('sim-refunds')}>- {money(simulated.refunds)}</dd>
          </>
        ) : null}
        <dt>Comissão Webag (simulada)</dt>
        <dd data-testid={T('sim-commission')}>- {money(simulated.commission)}</dd>
        <dt className={s.sumStrong}>Resultado simulado</dt>
        <dd className={s.sumStrong}>{money(simulated.result)}</dd>
      </dl>
    </section>
  );
}

function Summary({ storeId, period, view, direct }: { storeId: string; period: { from: string; to: string }; view: 'summary' | 'payments'; direct: boolean }) {
  const online = useOnline();
  const router = useRouter();
  // Pedindo `in_app`, a resposta traz as duas contas sem somar: `sales`/`commission`/`net` reais e `simulated` do teste (DEC-161).
  const query = useQuery({ queryKey: financeKeys.summary(storeId, period), queryFn: () => financeApi.summary(storeId, period, 'in_app') });
  if (query.isPending) return <SkeletonRows rows={4} height={96} label="Carregando os valores" />;
  if (query.isError && !query.data) return <ErrorState offline={!online || (query.error instanceof ApiError && query.error.isNetwork)} onRetry={() => void query.refetch()} testId={T('error')} />;
  const data = query.data;
  if (!data) return null;
  const zero = { amount: 0, currency: 'BRL' as const };
  // No teste o quadro aparece mesmo zerado; depois da virada, só enquanto houver pedido de teste no período.
  const testBlock = direct || (data.simulated?.orders ?? 0) > 0 ? <SimulatedSummary simulated={data.simulated ?? { orders: 0, gross: zero, deliveryFee: zero, commission: zero, result: zero }} /> : null;
  const hasReal = data.sales.orders > 0 || (data.commission.net?.amount ?? 0) !== 0 || data.net.amount !== 0;
  // Loja no teste que nunca vendeu de verdade: só o quadro do teste, sem falar em recebimento.
  if (direct && !hasReal) return testBlock;
  if (!hasReal && view === 'summary') {
    if (!testBlock) return <EmptyState icon={Wallet} title="Ainda sem vendas" text="Quando o primeiro pedido for pago, os números aparecem aqui." actionLabel="Ver meus pedidos" onAction={() => router.push(asRoute('/lojista/pedidos'))} testId={T('empty')} />;
    return (
      <div className={s.page}>
        <section className={s.block} aria-labelledby="fin-real" data-testid={T('real')}>
          <h2 id="fin-real" className="wb-text-title2">{SETTLEMENT_LABEL.in_app}</h2>
          <p className="wb-text-body" style={{ margin: 0 }} data-testid={T('real-empty')}>Ainda sem vendas reais neste período. Elas aparecem quando um pedido for pago.</p>
        </section>
        {testBlock}
      </div>
    );
  }
  const { receivable } = data;
  if (view === 'payments') {
    return (
      <div className={s.page}>
        <Banner tone="info">Você recebe direto na sua conta Mercado Pago. Aqui você acompanha o que já foi liberado. A carência é de {receivable.graceDays ?? 0} dias depois da entrega.</Banner>
        <ul className={s.kpis} aria-label="Recebimentos">
          <li className={s.kpi} data-testid={T('kpi-pending')}>
            <p className={cx('wb-text-caption-strong', s.kpiLabel)}>Pedidos em andamento</p>
            <p className={s.kpiValue}>{money(receivable.pending?.amount)}</p>
            <p className={cx('wb-text-caption', s.kpiNote)}>{receivable.pending?.orders ?? 0} pedidos</p>
          </li>
          <li className={s.kpi} data-testid={T('kpi-grace')}>
            <p className={cx('wb-text-caption-strong', s.kpiLabel)}>Em carência</p>
            <p className={s.kpiValue}>{money(receivable.inGrace?.amount)}</p>
            <p className={cx('wb-text-caption', s.kpiNote)}>{receivable.inGrace?.orders ?? 0} pedidos</p>
          </li>
          <li className={s.kpi} data-testid={T('kpi-received')}>
            <p className={cx('wb-text-caption-strong', s.kpiLabel)}>Já liberado</p>
            <p className={s.kpiValue}>{money(receivable.released?.amount)}</p>
            <p className={cx('wb-text-caption', s.kpiNote)}>{receivable.released?.orders ?? 0} pedidos</p>
          </li>
        </ul>
      </div>
    );
  }
  return (
    <div className={s.page}>
      {direct ? testBlock : null}
      {testBlock ? <h2 id="fin-real" className="wb-text-title2" style={{ margin: 0 }} data-testid={T('real')}>{SETTLEMENT_LABEL.in_app}</h2> : null}
      <ul className={s.kpis} aria-label="Resumo do período">
        <li className={s.kpi} data-testid={T('kpi-gross')}>
          <p className={cx('wb-text-caption-strong', s.kpiLabel)}>Vendas</p>
          <p className={s.kpiValue}>{money(data.sales.gross)}</p>
          <p className={cx('wb-text-caption', s.kpiNote)}>{data.sales.orders} pedidos</p>
        </li>
        <li className={s.kpi} data-testid={T('kpi-ticket')}>
          <p className={cx('wb-text-caption-strong', s.kpiLabel)}>Ticket médio</p>
          <p className={s.kpiValue}>{money(data.sales.averageTicket)}</p>
        </li>
        <li className={s.kpi} data-testid={T('kpi-net')}>
          <p className={cx('wb-text-caption-strong', s.kpiLabel)}>Você recebe</p>
          <p className={s.kpiValue}>{money(data.net)}</p>
          <p className={cx('wb-text-caption', s.kpiNote)}>Depois da comissão e da tarifa</p>
        </li>
      </ul>
      <SalesChart storeId={storeId} period={period} />
      <section className={s.block} aria-labelledby="fin-comp" data-testid={T('summary')}>
        <h2 id="fin-comp" className="wb-text-title2">Como chegamos neste valor</h2>
        <dl className={s.sum}>
          <dt>Vendas</dt>
          <dd>{money(data.sales.gross)}</dd>
          <dt>Comissão do Webag</dt>
          <dd data-testid={T('kpi-commission')}>- {money(data.commission.net)}</dd>
          <dt>Tarifa do pagamento</dt>
          <dd data-testid={T('kpi-fee')}>- {money(data.providerFees)}</dd>
          <dt>Estornos</dt>
          <dd data-testid={T('kpi-refunds')}>- {money(data.refunds)}</dd>
          <dt className={s.sumStrong}>Líquido</dt>
          <dd className={s.sumStrong}>{money(data.net)}</dd>
        </dl>
      </section>
      {direct ? null : testBlock}
      <p className="wb-text-caption" role="status" data-testid={T('updated')} style={{ margin: 0 }}>
        {query.isError ? `Atualizado às ${formatClock(new Date(query.dataUpdatedAt))}. Sem conexão agora.` : `Atualizado às ${formatClock(new Date(query.dataUpdatedAt))}.`}
      </p>
    </div>
  );
}

function Statement({ storeId, period, direct }: { storeId: string; period: { from: string; to: string }; direct: boolean }) {
  // Uma lista por tipo de venda: o teste (comissão simulada) nunca se mistura com o dinheiro real.
  const [settlement, setSettlement] = useState<Settlement>(direct ? 'direct' : 'in_app');
  const online = useOnline();
  const toast = useToast();
  const [exporting, setExporting] = useState(false);
  const query = useInfiniteQuery({
    queryKey: financeKeys.statement(storeId, period, settlement),
    queryFn: ({ pageParam }) => financeApi.statement(storeId, period, settlement, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

  async function exportCsv() {
    if (!online) {
      toast.show('Conecte-se para exportar.');
      return;
    }
    setExporting(true);
    try {
      const response = await fetch(financeApi.csvUrl(storeId, period, settlement), { credentials: 'same-origin', headers: { 'x-webag-client': 'web' } });
      if (!response.ok) throw new Error(String(response.status));
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = `extrato-${settlement === 'direct' ? 'teste' : 'vendas-reais'}-${period.from}-a-${period.to}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      toast.show('Extrato exportado.');
    } catch {
      toast.show('Não foi possível exportar. Tente de novo.');
    } finally {
      setExporting(false);
    }
  }

  const rows = query.data?.pages.flatMap((page) => page.data) ?? [];
  const chooser = (
    <div className={s.periods} role="group" aria-label="Tipo de venda">
      {(['direct', 'in_app'] as const).map((id) => (
        <button key={id} type="button" className={cx(s.chip, settlement === id && s.chipOn, 'wb-text-body-strong')} aria-pressed={settlement === id} onClick={() => setSettlement(id)} data-testid={T(`statement-${id}`)}>
          {SETTLEMENT_LABEL[id]}
        </button>
      ))}
    </div>
  );

  if (query.isPending || (query.isError && !query.data)) {
    return (
      <div className={s.page}>
        {chooser}
        {query.isPending ? <SkeletonRows rows={6} height={72} label="Carregando o extrato" /> : <ErrorState offline={!online || (query.error instanceof ApiError && query.error.isNetwork)} onRetry={() => void query.refetch()} testId={T('error')} />}
      </div>
    );
  }

  return (
    <div className={s.page}>
      {chooser}
      <div className={s.row}>
        <Button icon={<DownloadSimple size={24} aria-hidden="true" />} onClick={() => void exportCsv()} loading={exporting} loadingLabel="Preparando…" data-testid={T('export')}>
          Exportar CSV
        </Button>
      </div>
      {rows.length === 0 ? (
        <p className="wb-text-body" data-testid={T('statement-empty')}>{settlement === 'direct' ? 'Sem vendas do teste neste período.' : 'Sem vendas reais neste período.'}</p>
      ) : (
        <ul className={s.stmt} aria-label="Extrato por pedido">
          {rows.map((row) => {
            const test = row.settlement === 'direct';
            const standing = test ? notCounted(row.orderStatus) : null;
            return (
              <li key={row.orderId} className={s.stmtRow} data-testid={T(`payment-${row.orderId}`)}>
                <span className="wb-text-body-strong">{row.number}</span>
                <span className={cx('wb-text-body-strong', s.num)}>{money(row.net)}</span>
                <span className="wb-text-caption">
                  {formatDateTime(row.paidAt)} · Vendas {money(row.gross)}
                  {test ? ` · Entrega ${money(row.deliveryFee)} · Devolvido ${money(row.refunds)}` : ''} · Comissão {money(row.commission)}
                  {test ? ' (simulada)' : ''}
                </span>
                <span className={s.num}>
                  {standing ? (
                    <Badge tone="neutral" icon={standing.pending ? <Clock size={16} aria-hidden="true" /> : undefined}>{standing.label}</Badge>
                  ) : (
                    <Badge tone={row.payoutStatus === 'released' ? 'success' : row.payoutStatus === 'in_grace' || row.payoutStatus === 'direct' ? 'warning' : 'neutral'}>{PAYOUT_LABEL[row.payoutStatus]}</Badge>
                  )}
                </span>
                {standing ? <span className={cx('wb-text-caption', s.stmtHint)}>{standing.hint}</span> : null}
              </li>
            );
          })}
        </ul>
      )}
      {query.hasNextPage ? (
        <Button variant="secondary" onClick={() => void query.fetchNextPage()} loading={query.isFetchingNextPage} loadingLabel="Carregando…" data-testid={T('page-next')}>
          Ver mais lançamentos
        </Button>
      ) : null}
    </div>
  );
}
