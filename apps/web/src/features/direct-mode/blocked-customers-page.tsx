'use client';

import { LockOpen, UserCircleCheck } from '@phosphor-icons/react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { PageHeader } from '@/components/panel/page-header';
import { ReasonDialog, UserMessageError } from '@/components/panel/reason-dialog';
import { useSession } from '@/components/panel/session-context';
import { Badge, Banner, Button, ButtonLink, EmptyState, ErrorState, NoAccessState, SkeletonRows, cx, ui, useToast } from '@/components/ui';
import k from '@/components/panel/kit.module.css';
import { adminDirectApi, adminDirectKeys, type BlockedCustomer } from '@/lib/api/admin-direct';
import { ApiError } from '@/lib/api/errors';
import { saveErrorMessage } from '@/lib/api/messages';
import { formatDateTime } from '@/lib/format';
import { asRoute } from '@/lib/routes';
import { tid } from '@/lib/testid';
import { useOnline } from '@/lib/use-online';

const T = (id: string) => tid('clientes', id);

/** WB-404 C5: quem está bloqueado por não comparecer nos pedidos sem pagamento, e o desbloqueio com motivo (auditado). */
export function BlockedCustomersPage() {
  const { canView, canEdit } = useSession();
  const online = useOnline();
  const toast = useToast();
  const client = useQueryClient();
  const allowed = canView('clientes');
  const editable = canEdit('clientes');
  const [asking, setAsking] = useState<BlockedCustomer | null>(null);
  const query = useInfiniteQuery({
    queryKey: adminDirectKeys.blocked,
    queryFn: ({ pageParam }) => adminDirectApi.blocked(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: allowed,
  });
  if (!allowed) return <NoAccessState />;
  const rows = query.data?.pages.flatMap((page) => page.data) ?? [];
  return (
    <div className={k.page}>
      <PageHeader title="Clientes bloqueados" description="Quem faltou na entrega ou na retirada vezes demais na mesma loja. O bloqueio vale só naquela loja." />
      {!editable ? <Banner tone="info" testId={T('read-only')}>Você pode ver. Só Operação e Super admin desbloqueiam.</Banner> : null}
      {!online ? <Banner tone="warning" offline>Sem conexão. Nada foi alterado.</Banner> : null}
      {query.isPending ? (
        <SkeletonRows rows={3} height={96} label="Carregando os clientes bloqueados" />
      ) : !query.data ? (
        <ErrorState offline={!online || (query.error instanceof ApiError && query.error.isNetwork)} onRetry={() => void query.refetch()} title="Não conseguimos carregar os clientes bloqueados" testId={T('error')} />
      ) : rows.length === 0 ? (
        <EmptyState icon={UserCircleCheck} title="Nenhum cliente bloqueado" text="Quando alguém for bloqueado por não comparecer, aparece aqui." testId={T('empty')} />
      ) : (
        <>
          <ul className={k.list} aria-label="Clientes bloqueados">
            {rows.map((customer) => (
              <li key={customer.userId} className={k.card} data-testid={T(`row-${customer.userId}`)}>
                <div className={k.row}>
                  <span className="wb-text-body-strong">{customer.name}</span>
                  {customer.reviewRequested ? <Badge tone="warning">Pediu revisão</Badge> : null}
                </div>
                <span className={cx('wb-text-caption', k.muted)}>
                  {customer.emailMasked ? `${customer.emailMasked} · ` : ''}Última falta em {formatDateTime(customer.lastOccurrenceAt)}
                </span>
                <span className="wb-text-body">Bloqueado em: {customer.blockedStores.map((store) => `${store.storeName} (${store.occurrences} ${store.occurrences === 1 ? 'falta' : 'faltas'})`).join(', ')}</span>
                <div className={k.actions}>
                  <ButtonLink variant="text" href={asRoute(`/admin/usuarios/${customer.userId}`)}>Ver ocorrências<span className={ui.srOnly}> de {customer.name}</span></ButtonLink>
                  {editable ? (
                    <Button variant="secondary" icon={<LockOpen size={20} aria-hidden="true" />} onClick={() => setAsking(customer)} disabled={!online} data-testid={T(`unblock-${customer.userId}`)}>Desbloquear</Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          {query.hasNextPage ? <Button variant="secondary" onClick={() => void query.fetchNextPage()} loading={query.isFetchingNextPage} loadingLabel="Carregando…">Ver mais</Button> : null}
        </>
      )}
      {asking ? (
        <ReasonDialog
          title={`Desbloquear ${asking.name}?`}
          description="As faltas deixam de contar e a pessoa volta a pedir agora. O motivo vai para a auditoria."
          confirmLabel="Desbloquear cliente"
          fieldNoun="o motivo do desbloqueio"
          minReason={5}
          maxReason={300}
          testIds={{ dialog: T('dialog'), reason: T('reason'), confirm: T('confirm') }}
          onConfirm={async (reason) => {
            try {
              await adminDirectApi.unblockDirect(asking.userId, reason);
            } catch (caught) {
              if (caught instanceof ApiError && caught.status === 403) throw new UserMessageError('Seu perfil não pode desbloquear clientes.');
              throw new UserMessageError(saveErrorMessage(caught, 'Não foi possível desbloquear. Nada foi alterado.'));
            }
            await client.invalidateQueries({ queryKey: adminDirectKeys.blocked });
            toast.show('Cliente desbloqueado. Registrado na auditoria.');
          }}
          onClose={() => setAsking(null)}
        />
      ) : null}
    </div>
  );
}
