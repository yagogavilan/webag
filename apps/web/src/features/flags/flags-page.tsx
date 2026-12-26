'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { PageHeader } from '@/components/panel/page-header';
import { ReasonDialog, UserMessageError } from '@/components/panel/reason-dialog';
import { useSession } from '@/components/panel/session-context';
import { PaymentModeCard } from '@/features/direct-mode/payment-mode-card';
import { adminDirectApi, adminDirectKeys, type PaymentModeView } from '@/lib/api/admin-direct';
import { ApiError } from '@/lib/api/errors';
import { saveErrorMessage } from '@/lib/api/messages';
import { Banner, NoAccessState, QueryBoundary, Switch, cx, ui, useToast } from '@/components/ui';
import s from '@/components/panel/panel.module.css';
import { adminApi, keys, type FeatureFlag } from '@/lib/api/admin';
import { formatDateTime } from '@/lib/format';
import { tid } from '@/lib/testid';
import { copyOf, leavesNoPayment } from './catalog';

const T = (id: string) => tid('flags', id);
const PROPAGATION_MS = 60_000;
/** ADR-021 e SEC-234: as flags que exigem motivo. Ligar o pagamento ainda confirma o que muda. */
const PAYMENT_FLAG = 'pagamento_no_app';
const CLOSED_TEST_FLAG = 'teste_fechado';
const needsReason = (key: string): boolean => key === PAYMENT_FLAG || key === CLOSED_TEST_FLAG;

export function FlagsPage() {
  const { canView, canEdit } = useSession();
  const client = useQueryClient();
  const toast = useToast();
  const query = useQuery({ queryKey: keys.flags, queryFn: adminApi.flags });
  const [asking, setAsking] = useState<FeatureFlag | null>(null);
  const [recent, setRecent] = useState<Record<string, true>>({});
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const set = useMutation({
    mutationFn: ({ key, enabled, extra }: { key: string; enabled: boolean; extra?: { reason?: string; confirm?: boolean } }) => adminApi.setFlag(key, enabled, extra),
  });
  const paymentMode = useQuery({ queryKey: adminDirectKeys.paymentMode, queryFn: adminDirectApi.paymentMode, enabled: canView('flags') });

  if (!canView('flags')) return <NoAccessState />;
  const editable = canEdit('flags');

  async function confirm(flag: FeatureFlag, reason: string) {
    const enabled = !flag.enabled;
    const name = copyOf(flag);
    setRowError((prev) => ({ ...prev, [flag.key]: '' }));
    const payment = flag.key === PAYMENT_FLAG;
    try {
      await set.mutateAsync({ key: flag.key, enabled, ...(needsReason(flag.key) ? { extra: { reason, ...(payment && enabled && (paymentMode.data?.storesWithoutPaymentAccount ?? 0) > 0 ? { confirm: true } : {}) } } : {}) });
    } catch (error) {
      setRowError((prev) => ({ ...prev, [flag.key]: `Não foi possível alterar. A flag continua ${flag.enabled ? 'ligada' : 'desligada'}.` }));
      if (payment) {
        // O número de lojas pode ter mudado desde a abertura: relê para o aviso mostrar o valor certo antes da segunda confirmação.
        void client.invalidateQueries({ queryKey: adminDirectKeys.paymentMode });
        if (error instanceof ApiError && (error.status === 409 || error.status === 400)) throw new UserMessageError(error.detail ?? saveErrorMessage(error));
      }
      throw error;
    }
    if (payment) await client.invalidateQueries({ queryKey: adminDirectKeys.paymentMode });
    await client.invalidateQueries({ queryKey: keys.flags });
    toast.show(`${enabled ? 'Ligada' : 'Desligada'}: ${name.name}. Registrado na auditoria.`);
    setRecent((prev) => ({ ...prev, [flag.key]: true }));
    timers.current.push(
      window.setTimeout(() => {
        setRecent((prev) => {
          const next = { ...prev };
          delete next[flag.key];
          return next;
        });
      }, PROPAGATION_MS),
    );
  }

  return (
    <>
      <PageHeader title="Feature flags" description="Ligue ou desligue uma função sem publicar uma versão. Toda mudança fica na auditoria." />
      <div style={{ maxWidth: 880 }}>
        <PaymentModeCard />
      </div>
      <QueryBoundary query={query} skeletonLabel="Carregando flags" skeleton={<div data-testid="skeleton" role="status" aria-label="Carregando flags" className={ui.skeletonList}>{Array.from({ length: 6 }, (_, i) => <span key={i} className={ui.skeleton} style={{ height: 72 }} aria-hidden="true" />)}</div>}>
        {(page) => (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, maxWidth: 880 }}>
            {page.data.map((flag) => {
              const copy = copyOf(flag);
              // Sem provedor no servidor a API recusa ligar (409): a chave fica travada e diz por quê, em vez de falhar no toque.
              const noProvider = flag.key === PAYMENT_FLAG && !flag.enabled && paymentMode.data?.providerConfigured === false;
              return (
                <li key={flag.key} className={s.listItem} data-testid={T(`flag-${flag.key}`)}>
                  <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <span className="wb-text-body-strong">{copy.name}</span>
                    <span className={cx('wb-text-caption', ui.muted)}>{copy.effect}</span>
                    <span className={cx('wb-text-caption', ui.muted)} data-testid={T(`flag-${flag.key}-meta`)}>
                      {recent[flag.key] ? 'Chega ao app em até 1 minuto.' : flag.updatedAt ? `Alterada em ${formatDateTime(flag.updatedAt)}` : 'Valor padrão'}
                    </span>
                    {noProvider ? <span className="wb-text-caption-strong" data-testid={T(`flag-${flag.key}-locked`)}>Somente leitura: configure o Mercado Pago no servidor antes de ligar.</span> : null}
                    {rowError[flag.key] ? <span className="wb-text-caption-strong" role="alert" style={{ color: 'var(--wb-color-text-danger)' }}>{rowError[flag.key]}</span> : null}
                  </div>
                  <Switch checked={flag.enabled} onChange={() => setAsking(flag)} label={copy.name} onText="Ligada" offText="Desligada" disabled={!editable || noProvider || (flag.key === PAYMENT_FLAG && !paymentMode.data)} testId={T(`flag-${flag.key}-switch`)} />
                </li>
              );
            })}
          </ul>
        )}
      </QueryBoundary>
      {asking ? <FlagDialog flag={asking} flags={query.data?.data ?? []} paymentMode={paymentMode.data} onConfirm={(reason) => confirm(asking, reason)} onClose={() => setAsking(null)} /> : null}
    </>
  );
}

function FlagDialog({ flag, flags, paymentMode, onConfirm, onClose }: { flag: FeatureFlag; flags: FeatureFlag[]; paymentMode: PaymentModeView | undefined; onConfirm: (reason: string) => Promise<unknown>; onClose: () => void }) {
  const copy = copyOf(flag);
  const turningOff = flag.enabled;
  const noPayment = turningOff && leavesNoPayment(flags, flag.key);
  const payment = flag.key === PAYMENT_FLAG;
  const hidden = payment && !turningOff ? (paymentMode?.storesWithoutPaymentAccount ?? 0) : 0;
  return (
    <ReasonDialog
      title={`${turningOff ? 'Desligar' : 'Ligar'} ${copy.name.charAt(0).toLowerCase()}${copy.name.slice(1)}?`}
      description={turningOff ? `${copy.effect} Vale em até 1 minuto. Pedidos já criados seguem normalmente.` : 'Passa a valer no app em até 1 minuto.'}
      /* Só `pagamento_no_app` exige motivo (ADR-021); nas outras a auditoria guarda antes e depois. */
      withReason={needsReason(flag.key)}
      minReason={5}
      maxReason={300}
      confirmLabel={noPayment ? 'Desligar mesmo assim' : `${turningOff ? 'Desligar' : 'Ligar'} ${copy.short}`}
      destructive={turningOff}
      warning={
        noPayment ? (
          <Banner tone="danger" testId={T('last-payment-warning')}>Sem PIX e sem cartão, ninguém consegue pagar.</Banner>
        ) : hidden > 0 ? (
          <Banner tone="danger" testId={T('stores-hidden-warning')}>
            {hidden} {hidden === 1 ? 'loja aprovada sem conta de recebimento vai sumir' : 'lojas aprovadas sem conta de recebimento vão sumir'} do app. O painel de cada uma mostra o que falta.
          </Banner>
        ) : null
      }
      {...(needsReason(flag.key) ? { testIds: { reason: T('reason'), confirm: T('confirm') } } : {})}
      onConfirm={onConfirm}
      onClose={onClose}
    />
  );
}

