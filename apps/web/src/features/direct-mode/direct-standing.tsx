'use client';

import { LockOpen } from '@phosphor-icons/react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { ReasonDialog, UserMessageError } from '@/components/panel/reason-dialog';
import { useSession } from '@/components/panel/session-context';
import { Badge, Banner, Button, SkeletonRows, cx, useToast } from '@/components/ui';
import { adminDirectApi, adminDirectKeys, type DirectOrderStanding } from '@/lib/api/admin-direct';
import { ApiError } from '@/lib/api/errors';
import { saveErrorMessage } from '@/lib/api/messages';
import { formatDateTime } from '@/lib/format';
import { asRoute } from '@/lib/routes';
import { tid } from '@/lib/testid';
import { useOnline } from '@/lib/use-online';
import s from '../admin-ops/ops.module.css';

const T = (id: string) => tid('bloqueio-teste', id);
const REASON_LABEL = { pickup_expired: 'Retirada não feita no prazo', nobody_home: 'Ninguém para receber a entrega' } as const;

const pending = (data: DirectOrderStanding): number => data.occurrences.filter((o) => !o.waivedAt).length;

/** WB-404 C5 e DEC-156: não comparecimentos do cliente nos pedidos sem pagamento e o desbloqueio (Operação e Super admin). */
export function DirectStanding({ userId, name }: { userId: string; name: string }) {
  const { can } = useSession();
  const online = useOnline();
  const toast = useToast();
  const client = useQueryClient();
  const [asking, setAsking] = useState(false);
  const query = useQuery({ queryKey: adminDirectKeys.directStanding(userId), queryFn: () => adminDirectApi.directStanding(userId), enabled: can('users:read') });
  if (!can('users:read')) return null;
  const data = query.data;
  const count = data ? pending(data) : 0;

  return (
    <section className={s.block} aria-labelledby="us-direct" data-testid={T('section')}>
      <h2 id="us-direct" className="wb-text-title2">Pedidos de teste (sem pagamento)</h2>
      {query.isPending ? (
        <SkeletonRows rows={2} height={32} label="Carregando a situação do cliente" />
      ) : !data ? (
        <Banner tone="warning" testId={T('error')} action={<Button size="sm" variant="secondary" onClick={() => void query.refetch()}>Tentar de novo</Button>}>
          Não conseguimos carregar a situação deste cliente.
        </Banner>
      ) : (
        <>
          <p className="wb-text-body" style={{ margin: 0 }}>
            <Badge tone={data.blocked ? 'danger' : 'success'} testId={T('state')}>{data.blocked ? 'Bloqueado para pedir' : 'Pode pedir'}</Badge>{' '}
            {data.blocked && data.blockedStores.length > 0 ? `Bloqueado em: ${data.blockedStores.map((store) => store.storeName).join(', ')}. ` : ''}
            {count} {count === 1 ? 'não comparecimento conta' : 'não comparecimentos contam'} (bloqueia com {data.limit} na mesma loja em 30 dias). {data.openOrders} {data.openOrders === 1 ? 'pedido em aberto' : 'pedidos em aberto'}.
          </p>
          {data.occurrences.length === 0 ? (
            <p className={cx('wb-text-body', s.muted)} data-testid={T('empty')}>Nenhum não comparecimento.</p>
          ) : (
            <ul className={s.list}>
              {data.occurrences.map((item) => (
                <li key={item.orderId} className={s.cardTop}>
                  {can('orders:read') ? <Link href={asRoute(`/admin/pedidos/${item.orderId}`)} className={cx('wb-text-body-strong', s.titleLink)}>#{item.number}</Link> : <span className="wb-text-body-strong">#{item.number}</span>}
                  <span className={cx('wb-text-caption', s.muted)}>
                    {REASON_LABEL[item.reason]} · {item.storeName} · {formatDateTime(item.at)}
                    {item.waivedAt ? ` · desfeito em ${formatDateTime(item.waivedAt)}` : ''}
                  </span>
                  {item.reviewRequestedAt && !item.waivedAt ? (
                    <span className="wb-text-body" data-testid={T(`review-${item.orderId}`)}>
                      <Badge tone="warning">Cliente pediu revisão</Badge> {item.reviewNote ?? 'Sem mensagem.'}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {(data.blocked || data.occurrences.some((o) => o.reviewRequestedAt && !o.waivedAt)) && can('users:block') ? (
            <div>
              <Button variant="secondary" icon={<LockOpen size={20} aria-hidden="true" />} onClick={() => setAsking(true)} disabled={!online} data-testid={T('unblock')}>Desbloquear cliente</Button>
            </div>
          ) : null}
          {data.blocked && !can('users:block') ? <p className={cx('wb-text-caption', s.muted)} data-testid={T('read-only')}>Você pode ver. Só Operação e Super admin desbloqueiam.</p> : null}
        </>
      )}
      {asking && data ? (
        <ReasonDialog
          title={`Desbloquear ${name}?`}
          description={`${count === 1 ? 'A ocorrência deixa' : `As ${count} ocorrências deixam`} de contar e a pessoa volta a pedir agora. O motivo vai para a auditoria.`}
          confirmLabel="Desbloquear cliente"
          fieldNoun="o motivo do desbloqueio"
          fieldHint="Não escreva dados pessoais."
          minReason={5}
          maxReason={300}
          testIds={{ dialog: T('dialog'), reason: T('reason'), confirm: T('confirm') }}
          onConfirm={async (reason) => {
            try {
              client.setQueryData(adminDirectKeys.directStanding(userId), await adminDirectApi.unblockDirect(userId, reason));
            } catch (caught) {
              if (caught instanceof ApiError && caught.status === 403) throw new UserMessageError('Seu perfil não pode desbloquear clientes.');
              throw new UserMessageError(saveErrorMessage(caught, 'Não foi possível desbloquear. Nada foi alterado.'));
            }
            toast.show('Cliente desbloqueado. Registrado na auditoria.');
          }}
          onClose={() => setAsking(false)}
        />
      ) : null}
    </section>
  );
}
