import type { AddTestGuestRequest, AdminCommissionReport, BlockedCustomerPage, BlockedCustomerPageDataItem, AppRelease, AppReleaseList, AppReleasePlatform, DirectOrderStanding, PaymentModeView, SetAppReleaseRequest, StoreLocation, TestGuest, TestGuestPage } from '@webag/shared';
import type { AuditRow, Page } from './admin';
import { apiRequest } from './client';

/**
 * v1.2, teste sem pagamento no app (ADR-021, contrato 0.6.0): modo de pagamento efetivo, localização da loja informada pelo admin,
 * versão mínima do app, clientes bloqueados por não comparecimento e comissão simulada x real.
 */
export type BlockedCustomer = BlockedCustomerPageDataItem;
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
  blocked: (cursor?: string) => apiRequest<BlockedCustomerPage>(A, 'admin/direct-orders/blocked', { query: { cursor, limit: 50 } }),
  // Não há rota de "desbloqueados": o histórico vem da auditoria (que só devolve ao super admin as ações dos outros).
  unblockedLog: (cursor?: string) => apiRequest<Page<AuditRow>>(A, 'admin/audit-log', { query: { action: 'user.direct_orders_unblock', cursor, limit: 20 } }),
};

export const adminDirectKeys = {
  paymentMode: ['admin', 'payment-mode'] as const,
  appReleases: ['admin', 'app-version'] as const,
  directStanding: (userId: string) => ['admin', 'users', userId, 'direct-orders'] as const,
  blocked: ['admin', 'direct-orders', 'blocked'] as const,
  unblocked: ['admin', 'direct-orders', 'unblocked'] as const,
  commissions: (from: string, to: string) => ['admin', 'commissions-report', from, to] as const,
};

/** SEC-234: lista de convidados do teste fechado (contrato 0.7.0). Permissão `users:block` (Super admin e Operação). */
export type { AddTestGuestRequest, TestGuest, TestGuestPage };
export const testGuestsApi = {
  list: (cursor?: string) => apiRequest<TestGuestPage>(A, 'admin/test-guests', { query: { cursor, limit: 50 } }),
  add: (body: AddTestGuestRequest) => apiRequest<TestGuest>(A, 'admin/test-guests', { method: 'POST', body }),
  remove: (guestId: string) => apiRequest<void>(A, `admin/test-guests/${guestId}`, { method: 'DELETE' }),
};
export const testGuestKeys = { all: ['admin', 'test-guests'] as const };
