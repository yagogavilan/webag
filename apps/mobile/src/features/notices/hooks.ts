import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { fetchFollows, fetchFollowState, deleteFollow, putFollow } from '../../api/notices-api';
import { useSession } from '../../api/session';

/** Dado da conta: tudo sob `['follows']`, que sai do cache no fim da sessão (SEC-122, `clearFavoritesCache`). */
export const FOLLOWED_IDS_KEY = ['follows', 'ids'] as const;
export const FOLLOWS_LIST_KEY = ['follows', 'list'] as const;
export const followStateKey = (storeId: string) => ['follows', 'state', storeId] as const;
/** Versão do texto de consentimento que o cliente aceitou nesta sessão (usada pelo "Desfazer"). */
export const followReadKey = (storeId: string) => ['follows', 'read', storeId] as const;

export function useFollowState(storeId: string) {
  const authed = useSession().status === 'authenticated';
  return useQuery({ queryKey: followStateKey(storeId), queryFn: () => fetchFollowState(storeId), enabled: authed, staleTime: 60_000 });
}

/** Ids de todas as lojas seguidas (chave das linhas de Favoritos). Em série, no máximo 6 páginas de 50. */
async function loadFollowedIds(): Promise<ReadonlySet<string>> {
  const ids = new Set<string>();
  let cursor: string | undefined;
  for (let page = 0; page < 6; page++) {
    const result = await fetchFollows({ limit: 50, ...(cursor ? { cursor } : {}) });
    for (const f of result.data) ids.add(f.storeId);
    if (!result.nextCursor) break;
    cursor = result.nextCursor;
  }
  return ids;
}

export function useFollowedIds(enabled = true) {
  const authed = useSession().status === 'authenticated';
  return useQuery({ queryKey: FOLLOWED_IDS_KEY, queryFn: loadFollowedIds, enabled: authed && enabled, staleTime: 60_000 });
}

/** O cliente segue a loja, pelo que o cache já sabe (sem chamada). */
export function isFollowingCached(client: QueryClient, storeId: string): boolean {
  const state = client.getQueryData<{ following: boolean }>(followStateKey(storeId));
  if (state) return state.following;
  return client.getQueryData<ReadonlySet<string>>(FOLLOWED_IDS_KEY)?.has(storeId) ?? false;
}

/**
 * Liga e desliga sem atualização otimista: é um consentimento, a chave só muda quando o servidor confirma. Ligar sempre envia a versão
 * do texto que o cliente leu.
 */
export function useSetFollow() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ storeId, version }: { storeId: string; version: string | null }) => {
      if (version === null) {
        await deleteFollow(storeId);
        return false;
      }
      await putFollow(storeId, version);
      return true;
    },
    onSuccess: (following, { storeId }) => {
      client.setQueryData<{ following: boolean }>(followStateKey(storeId), (old) => (old ? { ...old, following } : old));
      client.setQueryData<ReadonlySet<string>>(FOLLOWED_IDS_KEY, (old) => {
        if (!old) return old;
        const next = new Set(old);
        if (following) next.add(storeId);
        else next.delete(storeId);
        return next;
      });
      void client.invalidateQueries({ queryKey: ['follows'] });
    },
  });
}
