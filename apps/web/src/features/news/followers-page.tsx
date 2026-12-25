'use client';

import { Users } from '@phosphor-icons/react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Banner, Button, EmptyState, ErrorState, SkeletonRows, cx } from '@/components/ui';
import k from '@/components/panel/kit.module.css';
import { ApiError } from '@/lib/api/errors';
import { storeNewsApi, storeNewsKeys } from '@/lib/api/store-notices';
import { ltid } from '@/lib/testid';
import { useOnline } from '@/lib/use-online';
import { NewsFrame } from './news-frame';

const T = (id: string) => ltid('novidades', id);

export function FollowersPage() {
  return <NewsFrame tab="followers">{(store) => <Followers storeId={store.id} />}</NewsFrame>;
}

/** WB-418: primeiro nome e bairro, nada além; sem exportação. */
function Followers({ storeId }: { storeId: string }) {
  const online = useOnline();
  const query = useInfiniteQuery({
    queryKey: storeNewsKeys.followers(storeId),
    queryFn: ({ pageParam }) => storeNewsApi.followers(storeId, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  if (query.isPending) return <SkeletonRows rows={4} height={40} label="Carregando a lista" />;
  if (!query.data) return <ErrorState offline={!online || (query.error instanceof ApiError && query.error.isNetwork)} onRetry={() => void query.refetch()} title="Não conseguimos carregar a lista" testId={T('followers-error')} />;
  const rows = query.data.pages.flatMap((page) => page.data);
  const total = query.data.pages[0]!.total;
  if (rows.length === 0) return <EmptyState icon={Users} title="Ninguém ativou os avisos ainda" text="Quem ativar as novidades na página da sua loja aparece aqui." testId={T('followers-empty')} />;
  return (
    <div className={k.page}>
      <p className="wb-text-body-strong" style={{ margin: 0 }} data-testid={T('followers-total')}>{total} {total === 1 ? 'pessoa ativou' : 'pessoas ativaram'} os avisos</p>
      <p className={cx('wb-text-caption', k.muted)}>Só primeiro nome e bairro. Sem telefone, e-mail ou endereço, e sem exportar.</p>
      <ul className={k.list} aria-label="Quem ativou">
        {rows.map((follower, index) => (
          <li key={`${follower.firstName}-${index}`} className="wb-text-body">
            {follower.firstName} · {follower.neighborhood ?? 'Bairro não informado'}
          </li>
        ))}
      </ul>
      {query.isFetchNextPageError ? <Banner tone="danger">Não conseguimos carregar o resto da lista. Ela está incompleta.</Banner> : null}
      {query.hasNextPage ? <Button variant="secondary" onClick={() => void query.fetchNextPage()} loading={query.isFetchingNextPage} loadingLabel="Carregando…" data-testid={T('followers-more')}>{query.isFetchNextPageError ? 'Tentar de novo' : 'Ver mais'}</Button> : null}
    </div>
  );
}
