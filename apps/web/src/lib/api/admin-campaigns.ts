import type { AdminProductPage, AdminPromoPage, AdminPromoPageList, AdminStoreNoticeDetail, AdminStoreNoticeItem, AdminStoreNoticeList, CreatePromoPageRequest, NoticeDefaults, NoticeLimitChange, NoticeLimitValues, NoticePushState, NoticeStatus, PromoItemRef, TestSummaryReport, TestSummaryRow, UpdatePromoPageRequest } from '@webag/shared';
import { apiDownload, apiRequest } from './client';

/** v1.2, leva B (contrato 0.7.0): páginas de promoção, notificações das lojas (WB-419) e números do teste (WB-405). */
export type { AdminPromoPage, AdminStoreNoticeDetail, AdminStoreNoticeItem, AdminStoreNoticeList, CreatePromoPageRequest, NoticeDefaults, NoticeLimitChange, NoticeLimitValues, NoticePushState, NoticeStatus, PromoItemRef, TestSummaryReport, TestSummaryRow, UpdatePromoPageRequest };
const A = 'admin' as const;

export interface UpdateStoreNoticeSettings {
  enabled?: boolean;
  perDay?: number;
  perWeek?: number;
  perMonth?: number;
}

export const promoApi = {
  list: (cursor?: string) => apiRequest<AdminPromoPageList>(A, 'admin/promo-pages', { query: { cursor, limit: 50 } }),
  get: (id: string) => apiRequest<AdminPromoPage>(A, `admin/promo-pages/${id}`),
  create: (body: CreatePromoPageRequest) => apiRequest<AdminPromoPage>(A, 'admin/promo-pages', { method: 'POST', body }),
  update: (id: string, body: UpdatePromoPageRequest) => apiRequest<AdminPromoPage>(A, `admin/promo-pages/${id}`, { method: 'PATCH', body }),
  remove: (id: string) => apiRequest<void>(A, `admin/promo-pages/${id}`, { method: 'DELETE' }),
};

export const storeNoticesApi = {
  defaults: () => apiRequest<NoticeDefaults>(A, 'admin/store-notices/defaults'),
  setDefaults: (body: NoticeLimitValues) => apiRequest<NoticeDefaults>(A, 'admin/store-notices/defaults', { method: 'PUT', body }),
  stores: (cursor?: string) => apiRequest<AdminStoreNoticeList>(A, 'admin/store-notices/stores', { query: { cursor, limit: 50 } }),
  store: (storeId: string) => apiRequest<AdminStoreNoticeDetail>(A, `admin/store-notices/stores/${storeId}`),
  update: (storeId: string, body: UpdateStoreNoticeSettings) => apiRequest<AdminStoreNoticeDetail>(A, `admin/store-notices/stores/${storeId}`, { method: 'PATCH', body }),
  /** WB-416: some do app na hora (agendado é cancelado) e a loja é avisada. `disableSends` é só do super admin (DEC-162). */
  removeNotice: (noticeId: string, body: { reasonCode: 'offense' | 'personal_data' | 'illegal' | 'spam'; note?: string; disableSends?: boolean }) =>
    apiRequest<{ status: string; reports: number }>(A, `admin/content-reports/store_notice/${noticeId}/remove`, { method: 'POST', body }),
};

export const testSummaryApi = {
  get: (from: string, to: string) => apiRequest<TestSummaryReport>(A, 'admin/reports/test-summary', { query: { from, to } }),
  export: (from: string, to: string) => apiDownload(A, 'admin/reports/test-summary.csv', { from, to }),
};

/** Busca para escolher os itens da página: só produto ativo (os pausados não aparecem no app). */
export const searchProducts = (q: string) => apiRequest<AdminProductPage>(A, 'admin/products', { query: { q, status: 'active', limit: 20 } });

export const campaignKeys = {
  promoPages: ['admin', 'promo-pages'] as const,
  promoPage: (id: string) => ['admin', 'promo-pages', id] as const,
  noticeDefaults: ['admin', 'store-notices', 'defaults'] as const,
  noticeStores: ['admin', 'store-notices', 'stores'] as const,
  noticeStore: (id: string) => ['admin', 'store-notices', 'stores', id] as const,
  noticesAll: ['admin', 'store-notices'] as const,
  testSummary: (from: string, to: string) => ['admin', 'test-summary', from, to] as const,
};
