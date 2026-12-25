'use client';

import { useQuery } from '@tanstack/react-query';
import { Banner, Button, Skeleton, cx, ui } from '@/components/ui';
import { useSession } from '@/components/panel/session-context';
import { adminDirectApi, adminDirectKeys, type PaymentModeView } from '@/lib/api/admin-direct';
import { tid } from '@/lib/testid';

const T = (id: string) => tid('modo-pagamento', id);

const PROVIDER_LABEL: Record<PaymentModeView['provider'], string> = { none: 'nenhum configurado no servidor', fake: 'simulado (só desenvolvimento)', mercadopago: 'Mercado Pago' };

export function paymentModeFacts(view: PaymentModeView): string[] {
  const facts = [`Provedor de pagamento: ${PROVIDER_LABEL[view.provider]}.`];
  // SEC-237: trocar o provedor no servidor nunca liga o pagamento sozinho.
  if (view.confirmationRequired) facts.push('Falta o super admin confirmar: ligue de novo "Pagamento no app" em Feature flags para este provedor.');
  if (view.openDirectOrders > 0) facts.push(`${view.openDirectOrders} ${view.openDirectOrders === 1 ? 'pedido de teste em aberto' : 'pedidos de teste em aberto'} (terminam sem cobrança).`);
  if (!view.inApp && view.storesWithoutPaymentAccount > 0) {
    facts.push(`${view.storesWithoutPaymentAccount} ${view.storesWithoutPaymentAccount === 1 ? 'loja aprovada sem conta de recebimento sumiria' : 'lojas aprovadas sem conta de recebimento sumiriam'} do app se o pagamento fosse ligado.`);
  }
  return facts;
}

/** WB-401: o modo de pagamento EFETIVO, só para leitura. Quem muda é a flag `pagamento_no_app` (super admin). */
export function PaymentModeCard() {
  const { can } = useSession();
  const query = useQuery({ queryKey: adminDirectKeys.paymentMode, queryFn: adminDirectApi.paymentMode, enabled: can('flags:read') });
  if (!can('flags:read')) return null;
  if (query.isPending) return <Skeleton height={72} label="Carregando o modo de pagamento" />;
  if (!query.data) {
    return (
      <Banner tone="warning" testId={T('error')} action={<Button size="sm" variant="secondary" onClick={() => void query.refetch()}>Tentar de novo</Button>}>
        Não conseguimos carregar o modo de pagamento.
      </Banner>
    );
  }
  const view = query.data;
  return (
    <Banner tone={view.inApp ? 'success' : 'info'} testId={T('card')}>
      <div>
        <strong data-testid={T('title')}>{view.inApp ? 'Pagamento no app ligado.' : 'Modo de teste: sem pagamento no app. Nada é cobrado e a comissão é simulada.'}</strong>
        <ul className={cx('wb-text-caption', ui.muted)} style={{ margin: '4px 0 0', paddingLeft: 20 }}>
          {paymentModeFacts(view).map((fact) => (
            <li key={fact}>{fact}</li>
          ))}
        </ul>
      </div>
    </Banner>
  );
}
