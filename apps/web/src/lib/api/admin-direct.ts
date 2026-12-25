import type { AdminCommissionReport, AppRelease, AppReleaseList, AppReleasePlatform, DirectOrderStanding, PaymentModeView, SetAppReleaseRequest, StoreLocation } from '@webag/shared';
import { apiRequest } from './client';

/**
 * v1.2, teste sem pagamento no app (ADR-021, contrato 0.6.0): modo de pagamento efetivo, localização da loja informada pelo admin,
 * versão mínima do app, clientes bloqueados por não comparecimento e comissão simulada x real.
 */
export type { AdminCommissionReport, AppRelease, AppReleaseList, AppReleasePlatform, DirectOrderStanding, PaymentModeView, SetAppReleaseRequest, StoreLocation };
const A = 'admin' as const;

export const adminDirectApi = {
  paymentMode: () => apiRequest<PaymentModeView>(A, 'admin/payment-mode'),
  setStoreLocation: (storeId: string, body: { lat: number; lng: number; reason: string }) => apiRequest<StoreLocation>(A, `admin/stores/${storeId}/location`, { method: 'PUT', body }),
  appReleases: () => apiRequest<AppReleaseList>(A, 'admin/app-version'),
  setAppRelease: (platform: AppReleasePlatform, body: SetAppReleaseRequest) => apiRequest<AppRelease>(A, `admin/app-version/${platform}`, { method: 'PUT', body }),
  directStanding: (userId: string) => apiRequest<DirectOrderStanding>(A, `admin/users/${userId}/direct-orders`),
  unblockDirect: (userId: string, reason: string) => apiRequest<DirectOrderStanding>(A, `admin/users/${userId}/direct-orders/unblock`, { method: 'POST', body: { reason } }),
  commissions: (from: string, to: string) => apiRequest<AdminCommissionReport>(A, 'admin/finance/commissions', { query: { from, to } }),
};

export const adminDirectKeys = {
  paymentMode: ['admin', 'payment-mode'] as const,
  appReleases: ['admin', 'app-version'] as const,
  directStanding: (userId: string) => ['admin', 'users', userId, 'direct-orders'] as const,
  commissions: (from: string, to: string) => ['admin', 'commissions-report', from, to] as const,
};
