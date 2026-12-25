import type { NoticeQuota, PublishNoticeRequest, StoreFollowerPage, StoreNotice, StoreNoticePage } from '@webag/shared';
import { apiRequest } from './client';

/** WB-414 e WB-418: novidades da loja (só o dono). Contrato 0.7.0. */
export type { NoticeQuota, PublishNoticeRequest, StoreFollowerPage, StoreNotice, StoreNoticePage };
const A = 'lojista' as const;

export const storeNewsApi = {
  quota: (storeId: string) => apiRequest<NoticeQuota>(A, `stores/${storeId}/notice-quota`),
  /** Só primeiro nome e bairro: a resposta não traz outro dado do cliente (LGPD, minimização). */
  followers: (storeId: string, cursor?: string) => apiRequest<StoreFollowerPage>(A, `stores/${storeId}/followers`, { query: { cursor, limit: 50 } }),
  history: (storeId: string, cursor?: string) => apiRequest<StoreNoticePage>(A, `stores/${storeId}/notices`, { query: { cursor, limit: 25 } }),
  publish: (storeId: string, body: PublishNoticeRequest, idempotencyKey: string) => apiRequest<StoreNotice>(A, `stores/${storeId}/notices`, { method: 'POST', body, idempotencyKey }),
  cancel: (storeId: string, noticeId: string) => apiRequest<StoreNotice>(A, `stores/${storeId}/notices/${noticeId}/cancel`, { method: 'POST' }),
  remove: (storeId: string, noticeId: string) => apiRequest<void>(A, `stores/${storeId}/notices/${noticeId}`, { method: 'DELETE' }),
};

export const storeNewsKeys = {
  all: (storeId: string) => ['lojista', 'news', storeId] as const,
  quota: (storeId: string) => ['lojista', 'news', storeId, 'quota'] as const,
  followers: (storeId: string) => ['lojista', 'news', storeId, 'followers'] as const,
  history: (storeId: string) => ['lojista', 'news', storeId, 'history'] as const,
  draft: (storeId: string) => ['lojista', 'news-draft', storeId] as const,
};
