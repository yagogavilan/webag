'use client';

import { Megaphone } from '@phosphor-icons/react';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Banner, Button, Dialog, EmptyState, ErrorState, SkeletonRows, cx, useToast } from '@/components/ui';
import k from '@/components/panel/kit.module.css';
import { ApiError } from '@/lib/api/errors';
import { saveErrorMessage } from '@/lib/api/messages';
import { storeNewsApi, storeNewsKeys, type StoreNotice } from '@/lib/api/store-notices';
import { formatDateTime } from '@/lib/format';
import { ltid } from '@/lib/testid';
import { useOnline } from '@/lib/use-online';
import { NewsFrame } from './news-frame';
import { clientsLabel } from './quota';

const T = (id: string) => ltid('novidades', id);
const REMOVAL_REASON: Record<string, string> = { offense: 'Ofensa', personal_data: 'Dado pessoal', illegal: 'Conteúdo ilegal', spam: 'Spam' };

export function noticeStatusLabel(notice: StoreNotice): string {
  if (notice.removedAt && notice.removedBy === 'admin') return `Removida pelo Webag${notice.removalReason ? `: ${REMOVAL_REASON[notice.removalReason] ?? notice.removalReason}` : ''}`;
  const base = {
    sent: `Recebida por ${notice.recipients}`,
    sending: 'Enviando',
    scheduled: `Agendada para ${notice.scheduledFor ? formatDateTime(notice.scheduledFor) : 'depois'}`,
    page_only: 'Só na página da loja',
    cancelled: 'Cancelada, não contou',
    failed: 'Não saiu, não contou',
  }[notice.status];
  return notice.removedAt ? `${base} · apagada da loja` : base;
}

export function SentNewsPage() {
  return <NewsFrame tab="sent">{(store) => <Sent storeId={store.id} />}</NewsFrame>;
}

function Sent({ storeId }: { storeId: string }) {
  const client = useQueryClient();
  const toast = useToast();
  const online = useOnline();
  const [asking, setAsking] = useState<{ notice: StoreNotice; action: 'cancel' | 'remove' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const query = useInfiniteQuery({
    queryKey: storeNewsKeys.history(storeId),
    queryFn: ({ pageParam }) => storeNewsApi.history(storeId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  if (query.isPending) return <SkeletonRows rows={3} height={96} label="Carregando as novidades enviadas" />;
  if (!query.data) return <ErrorState offline={!online || (query.error instanceof ApiError && query.error.isNetwork)} onRetry={() => void query.refetch()} title="Não conseguimos carregar as novidades" testId={T('sent-error')} />;
  const rows = query.data.pages.flatMap((page) => page.data);
  if (rows.length === 0) return <EmptyState icon={Megaphone} title="Você ainda não enviou novidades" text="O que você publicar aparece aqui, com a situação de cada envio." testId={T('sent-empty')} />;

  async function confirm() {
    if (!asking) return;
    setBusy(true);
    setError(null);
    try {
      if (asking.action === 'cancel') await storeNewsApi.cancel(storeId, asking.notice.id);
      else await storeNewsApi.remove(storeId, asking.notice.id);
      toast.show(asking.action === 'cancel' ? 'Envio cancelado. Ele não contou no limite.' : 'Novidade apagada da loja.');
    } catch (caught) {
      setError(caught instanceof ApiError && caught.code === 'NOTICE_NOT_CANCELLABLE' ? 'Este aviso já foi enviado: não dá para cancelar.' : saveErrorMessage(caught, 'Não foi possível concluir. Nada foi alterado.'));
    } finally {
      await client.invalidateQueries({ queryKey: storeNewsKeys.all(storeId) });
      setBusy(false);
      setAsking(null);
    }
  }

  return (
    <div className={k.page}>
      {error ? <Banner tone="danger" testId={T('sent-action-error')}>{error}</Banner> : null}
      <ul className={k.list} aria-label="Novidades enviadas">
        {rows.map((notice) => (
          <li key={notice.id} className={k.card} data-testid={T(`sent-${notice.id}`)}>
            <p className={cx('wb-text-body-strong', k.pre)}>{notice.text}</p>
            <span className={cx('wb-text-caption', k.muted)}>
              {formatDateTime(notice.createdAt)}{notice.authorName ? ` · ${notice.authorName}` : ''} · {noticeStatusLabel(notice)}
              {notice.status === 'scheduled' && notice.recipients > 0 ? ` · ${clientsLabel(notice.recipients)}` : ''}
            </span>
            {notice.status === 'scheduled' && !notice.removedAt ? (
              <div>
                <Button variant="text" onClick={() => setAsking({ notice, action: 'cancel' })} disabled={!online} data-testid={T(`sent-${notice.id}-cancel`)}>Cancelar envio</Button>
              </div>
            ) : null}
            {(notice.status === 'sent' || notice.status === 'page_only') && !notice.removedAt ? (
              <div>
                <Button variant="text" onClick={() => setAsking({ notice, action: 'remove' })} disabled={!online} data-testid={T(`sent-${notice.id}-remove`)}>Apagar da loja</Button>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {query.isFetchNextPageError ? <Banner tone="danger">Não conseguimos carregar mais. Tente de novo.</Banner> : null}
      {query.hasNextPage ? <Button variant="secondary" onClick={() => void query.fetchNextPage()} loading={query.isFetchingNextPage} loadingLabel="Carregando…">Ver mais</Button> : null}
      {asking ? (
        <Dialog
          title={asking.action === 'cancel' ? 'Cancelar o envio?' : 'Apagar da loja?'}
          onClose={() => setAsking(null)}
          locked={busy}
          testId={T('sent-dialog')}
          actions={
            <>
              <Button variant="destructive" loading={busy} loadingLabel="Aguarde…" onClick={() => void confirm()} data-testid={T('sent-confirm')}>{asking.action === 'cancel' ? 'Cancelar envio' : 'Apagar da loja'}</Button>
              <Button variant="text" onClick={() => setAsking(null)} disabled={busy}>Voltar</Button>
            </>
          }
        >
          <p className="wb-text-body" style={{ margin: 0 }}>{asking.action === 'cancel' ? 'Ninguém recebe o aviso e ele não conta no limite.' : 'Ela some da página da loja. Se já foi enviada, continua contando no limite.'}</p>
        </Dialog>
      ) : null}
    </div>
  );
}
