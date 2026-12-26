import { followStore, getStoreFollow, getStoreNoticePublic, listMyStoreFollows, listStoreNoticesPublic, unfollowStore, type FollowedStorePage, type PublicStoreNotice, type PublicStoreNoticeList, type StoreFollowState } from '@webag/shared';
import { request } from './http';

/** Novidades das lojas (WB-413, WB-415). Leitura dos avisos é pública; o opt-in exige conta e é idempotente (pode repetir). */
const PUBLIC = { auth: 'none', retry: true } as const;

export const fetchStoreNotices = (storeId: string, signal?: AbortSignal): Promise<PublicStoreNoticeList> =>
  request((init) => listStoreNoticesPublic(storeId, init), { ...PUBLIC, ...(signal ? { signal } : {}) });

/** 410 = apagado, removido ou vencido ("Aviso removido"). */
export const fetchStoreNotice = (noticeId: string, signal?: AbortSignal): Promise<PublicStoreNotice> =>
  request((init) => getStoreNoticePublic(noticeId, init), { ...PUBLIC, ...(signal ? { signal } : {}) });

export const fetchFollowState = (storeId: string): Promise<StoreFollowState> => request((init) => getStoreFollow(storeId, init), { retry: true });

export const putFollow = (storeId: string, acceptedTextVersion: string): Promise<StoreFollowState> =>
  request((init) => followStore(storeId, { acceptedTextVersion }, init), { retry: true });

export const deleteFollow = (storeId: string) => request((init) => unfollowStore(storeId, init), { retry: true });

export const fetchFollows = (params: { cursor?: string; limit?: number }): Promise<FollowedStorePage> =>
  request((init) => listMyStoreFollows(params, init), { retry: true });
