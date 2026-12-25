// DT-121: a API falsa responde pelo contrato. Cada resposta 2xx das rotas listadas em `CONTRACT_ROUTES` passa pelo schema zod
// gerado do openapi.yaml (`@webag/shared`). Campo faltando, tipo errado ou campo que o contrato não tem derruba a resposta
// (500 `FAKE_CONTRACT_MISMATCH`) e o `globalTeardown` do Playwright falha a rodada, mesmo que a tela engula o erro.
import { schemas } from '@webag/shared';

/** Rota da API falsa -> `operationId` do contrato. Rota JSON nova sem linha aqui também reprova a rodada. */
export const CONTRACT_ROUTES = {
  'POST /v1/auth/login': 'Login',
  'POST /v1/auth/mfa/verify': 'VerifyMfa',
  'POST /v1/auth/refresh': 'RefreshSession',
  'POST /v1/auth/password/forgot': 'ForgotPassword',
  'POST /v1/auth/password/reset': 'ResetPassword',
  'POST /v1/auth/password/reset/complete': 'CompleteResetPassword',
  'POST /v1/auth/invitations/accept': 'AcceptAdminInvitation',
  'GET /v1/me': 'GetMe',
  'POST /v1/me/password': 'ChangePassword',
  'POST /v1/admin/totp/setup': 'SetupTotp',
  'POST /v1/admin/totp/confirm': 'ConfirmTotp',
  'GET /v1/admin/regions/cities': 'ListCitiesAdmin',
  'POST /v1/admin/regions/cities': 'CreateCity',
  'PATCH /v1/admin/regions/cities/:id': 'UpdateCity',
  'POST /v1/admin/regions/cities/:id/neighborhoods': 'CreateNeighborhood',
  'PATCH /v1/admin/regions/neighborhoods/:id': 'UpdateNeighborhood',
  'GET /v1/admin/categories': 'ListCategoriesAdmin',
  'POST /v1/admin/categories': 'CreateCategory',
  'PATCH /v1/admin/categories/:id': 'UpdateCategory',
  'GET /v1/admin/parameters': 'ListParameters',
  'PUT /v1/admin/parameters/:key': 'UpdateParameter',
  'POST /v1/admin/parameters/:key/reset': 'ResetParameter',
  'GET /v1/admin/feature-flags': 'ListFeatureFlags',
  'PUT /v1/admin/feature-flags/:key': 'SetFeatureFlag',
  'GET /v1/admin/legal/:type': 'ListLegalVersions',
  'POST /v1/admin/legal/:type': 'PublishLegalDocument',
  'GET /v1/legal/:type': 'GetCurrentLegalDocument',
  'POST /v1/privacy/requests': 'SubmitPrivacyRequest',
  'GET /v1/admin/audit-log': 'ListAuditLog',
  'GET /v1/admin/admins': 'ListAdmins',
  'POST /v1/admin/admins': 'InviteAdmin',
  'GET /v1/categories': 'ListCategories',
  'GET /v1/regions': 'ListRegions',
  'GET /v1/cep/:cep': 'LookupCep',
  'POST /v1/auth/register': 'Register',
  'GET /v1/stores/mine': 'ListMyStores',
  'POST /v1/stores': 'CreateStore',
  'PATCH /v1/stores/:id/profile': 'UpdateStoreProfile',
  'GET /v1/stores/:id/documents': 'ListStoreDocuments',
  'POST /v1/stores/:id/submit': 'SubmitStore',
  'POST /v1/stores/:id/payment-account/connect': 'StartPaymentAccountConnect',
  'POST /v1/uploads': 'CreateUpload',
  'POST /v1/uploads/:id/complete': 'CompleteUpload',
  'GET /v1/admin/stores': 'ListAdminStores',
  'POST /v1/admin/stores/:id/documents/:doc/access': 'AccessStoreDocument',
  'POST /v1/admin/stores/:id/approve': 'ApproveStore',
  'POST /v1/admin/stores/:id/request-correction': 'RequestStoreCorrection',
  'POST /v1/admin/stores/:id/reject': 'RejectStore',
  'POST /v1/admin/stores/:id/suspend': 'SuspendStore',
  'POST /v1/admin/stores/:id/reactivate': 'ReactivateStore',
  'GET /v1/stores/:id/products': 'ListProducts',
  'GET /v1/stores/:id/product-drafts': 'ListProductDrafts',
  'GET /v1/stores/:id/catalog/quick-start': 'GetCatalogQuickStart',
  'POST /v1/stores/:id/products': 'CreateProduct',
  'GET /v1/stores/:id/products/import/template': 'GetProductImportTemplate',
  'POST /v1/stores/:id/products/import': 'ImportProducts',
  'GET /v1/stores/:id/products/table': 'ListProductTable',
  'POST /v1/stores/:id/products/bulk/:bid/undo': 'UndoBulkBatch',
  'POST /v1/stores/:id/products/bulk': 'BulkProducts',
  'GET /v1/stores/:id/products/:pid': 'GetProduct',
  'PATCH /v1/stores/:id/products/:pid': 'UpdateProduct',
  'PUT /v1/stores/:id/products/:pid/variants': 'SetProductVariants',
  'POST /v1/stores/:id/products/:pid/variants/:vid/stock': 'AdjustVariantStock',
  'PUT /v1/stores/:id/products/:pid/images': 'SetProductImages',
  'POST /v1/stores/:id/products/:pid/publish': 'PublishProduct',
  'POST /v1/stores/:id/products/:pid/pause': 'PauseProduct',
  'POST /v1/stores/:id/products/:pid/resume': 'ResumeProduct',
  'GET /v1/stores/:id/sections': 'ListSections',
  'POST /v1/stores/:id/sections': 'CreateSection',
  'GET /v1/stores/:id/orders': 'ListStoreOrders',
  'GET /v1/stores/:id/orders/:oid': 'GetStoreOrder',
  'POST /v1/stores/:id/orders/:oid/accept': 'AcceptOrder',
  'POST /v1/stores/:id/orders/:oid/refuse': 'RefuseOrder',
  'POST /v1/stores/:id/orders/:oid/status': 'AdvanceOrder',
  'GET /v1/stores/:id/exchanges': 'ListStoreExchanges',
  'GET /v1/stores/:id/reviews': 'ListStoreReviews',
  'PUT /v1/stores/:id/reviews/:rid/reply': 'ReplyToReview',
  'GET /v1/help': 'GetHelp',
  'GET /v1/me/deletion': 'GetAccountDeletion',
  'POST /v1/me/deletion': 'DeleteAccount',
  'GET /v1/me/data-exports': 'GetMyDataExport',
  'POST /v1/me/data-exports': 'RequestDataExport',
  'GET /v1/admin/exchanges/mediations': 'ListExchangeMediations',
  'POST /v1/admin/exchanges/mediations/:id/decision': 'DecideExchangeMediation',
  'POST /v1/auth/account-deletion/start': 'StartWebAccountDeletion',
  'POST /v1/auth/account-deletion/verify-code': 'VerifyWebAccountDeletionCode',
  'POST /v1/auth/account-deletion/finish': 'FinishWebAccountDeletion',
  'GET /v1/admin/logistics/deliveries': 'ListDeliveries',
  'GET /v1/admin/logistics/deliveries/:id': 'GetDelivery',
  'POST /v1/admin/logistics/deliveries/:id/contact-reveal': 'RevealDeliveryContact',
  'GET /v1/admin/logistics/couriers': 'ListCouriers',
  'POST /v1/admin/logistics/couriers': 'CreateCourier',
  'POST /v1/admin/logistics/deliveries/:id/assign': 'AssignDelivery',
  'POST /v1/admin/logistics/deliveries/assign-batch': 'AssignDeliveryBatch',
  'GET /v1/admin/logistics/deliveries/:id/whatsapp': 'GetDeliveryWhatsapp',
  'POST /v1/admin/logistics/deliveries/:id/status': 'UpdateDeliveryStatus',
  'GET /v1/card-intents/:token': 'GetCardIntent',
  'GET /v1/admin/overview/pending': 'GetAdminPendingCounts',
  'GET /v1/admin/alerts': 'ListAdminAlerts',
  'GET /v1/admin/alerts/summary': 'GetAdminAlertsSummary',
  'GET /v1/admin/alerts/kinds': 'ListAdminAlertKinds',
  'GET /v1/admin/alerts/:id': 'GetAdminAlert',
  'POST /v1/admin/alerts/:id/resolve': 'ResolveAdminAlert',
  'GET /v1/admin/users': 'SearchAdminUsers',
  'GET /v1/admin/users/:id': 'GetAdminUser',
  'POST /v1/admin/users/:id/block': 'BlockAdminUser',
  'POST /v1/admin/users/:id/unblock': 'UnblockAdminUser',
  'GET /v1/admin/orders': 'ListAdminOrders',
  'GET /v1/admin/orders/:id': 'GetAdminOrder',
  'POST /v1/admin/orders/:id/cancel': 'AdminCancelOrder',
  'POST /v1/admin/orders/:id/refunds': 'AdminRefundOrder',
  'GET /v1/config/maintenance': 'GetPublicMaintenance',
  'GET /v1/admin/maintenance': 'GetAdminMaintenance',
  'PUT /v1/admin/maintenance': 'SetMaintenance',
  'GET /v1/stores/:id/settings': 'GetStoreSettings',
  'GET /v1/config/flags': 'GetPublicFlags',
  'GET /v1/admin/payment-mode': 'GetPaymentMode',
  'PUT /v1/admin/stores/:id/location': 'SetStoreLocation',
  'GET /v1/admin/app-version': 'ListAppReleases',
  'PUT /v1/admin/app-version/:platform': 'SetAppRelease',
  'GET /v1/admin/test-guests': 'ListTestGuests',
  'POST /v1/admin/test-guests': 'AddTestGuest',
  'GET /v1/admin/users/:id/direct-orders': 'GetDirectOrderStanding',
  'POST /v1/admin/users/:id/direct-orders/unblock': 'UnblockDirectOrders',
  'GET /v1/admin/direct-orders/unblocked': 'ListUnblockedCustomers',
  'GET /v1/admin/finance/commissions': 'GetAdminCommissionReport',
  'GET /v1/stores/:id/finance/summary': 'GetStoreFinanceSummary',
  'GET /v1/stores/:id/finance/statement': 'GetStoreStatement',
  'GET /v1/admin/banners': 'ListAdminBanners',
  'POST /v1/admin/banners': 'CreateBanner',
  'PATCH /v1/admin/banners/:id': 'UpdateBanner',
  'POST /v1/admin/banners/:id/duplicate': 'DuplicateBanner',
  'GET /v1/admin/products': 'AdminListProducts',
  'GET /v1/admin/promo-pages': 'ListPromoPages',
  'POST /v1/admin/promo-pages': 'CreatePromoPage',
  'GET /v1/admin/store-notices/defaults': 'GetStoreNoticeDefaults',
  'GET /v1/admin/store-notices/stores': 'ListStoreNoticeSettings',
  'GET /v1/admin/store-notices/stores/:id': 'GetStoreNoticeSettings',
  'PATCH /v1/admin/store-notices/stores/:id': 'UpdateStoreNoticeSettings',
  'GET /v1/stores/:id/notice-quota': 'GetStoreNoticeQuota',
  'GET /v1/stores/:id/followers': 'ListStoreFollowers',
  'GET /v1/stores/:id/notices': 'ListStoreNotices',
  'POST /v1/stores/:id/notices': 'PublishStoreNotice',
  'POST /v1/admin/content-reports/store_notice/:id/remove': 'RemoveStoreNotice',
  'GET /v1/admin/direct-orders/blocked': 'ListBlockedCustomers',
  'GET /v1/admin/reports/test-summary': 'GetTestSummaryReport',
};

/** DT-121: divergências ainda não corrigidas (nenhuma é rota nova do v1.2). Remover a linha passa a validar a rota. */
export const PENDING_ROUTES = {
  'GET /v1/stores/:id': 'settings da loja incompleto (v1.0)',
  'GET /v1/admin/stores/:id': 'settings da loja incompleto (v1.0)',
  'GET /v1/stores/:id/onboarding': 'paymentAccount fora do formato (v1.0)',
  'GET /v1/stores/:id/payment-account': 'formato antigo da conta de recebimento (v1.0)',
  'POST /v1/stores/:id/payment-account/callback': 'formato antigo da conta de recebimento (v1.0)',
  'POST /v1/card-intents/:token/pay': 'payment fora do formato (pagamento no app, desligado no teste)',
  'POST /v1/stores/:id/exchanges/:xid/accept': 'resposta parcial da troca (v1.1)',
  'POST /v1/auth/account-deletion/review': 'intencional: manda `internal` para provar que o BFF filtra campo extra',
};

/** Campos que o schema não conhece: o zod os descarta, então aparecem no corpo enviado e somem no resultado. */
function unknownKeys(sent, parsed, path = '') {
  if (Array.isArray(sent)) return sent.flatMap((item, i) => unknownKeys(item, parsed?.[i], `${path}[${i}]`));
  if (!sent || typeof sent !== 'object' || !parsed || typeof parsed !== 'object') return [];
  return Object.keys(sent).flatMap((key) => (key in parsed ? unknownKeys(sent[key], parsed[key], path ? `${path}.${key}` : key) : [path ? `${path}.${key}` : key]));
}

export function schemaFor(operation) {
  const schema = schemas[`${operation}Response`];
  if (!schema) throw new Error(`Operação sem schema de resposta no contrato: ${operation}`);
  return schema;
}

/** Lista de problemas (vazia = a resposta cumpre o contrato). Valida o que vai no fio, não o objeto em memória. */
export function contractIssues(operation, body) {
  const sent = JSON.parse(JSON.stringify(body));
  const result = schemaFor(operation).safeParse(sent);
  if (!result.success) return result.error.issues.map((issue) => `${issue.path.join('.') || '(corpo)'}: ${issue.message}`);
  return unknownKeys(sent, result.data).map((key) => `${key}: campo que não existe no contrato`);
}

export const violations = [];

/** Confere a resposta 2xx de uma rota `/v1`; devolve os problemas e os guarda para o `globalTeardown`. */
export function checkResponse(route, body) {
  if (!route.includes(' /v1/') || route in PENDING_ROUTES) return [];
  const operation = CONTRACT_ROUTES[route];
  const issues = operation ? contractIssues(operation, body) : ['rota sem operação registrada em CONTRACT_ROUTES (e2e/fake-api/contract.mjs)'];
  if (issues.length) violations.push({ route, operation: operation ?? null, issues: issues.slice(0, 12) });
  return issues;
}

// Nome errado ou operação renomeada no contrato falha já na subida do servidor, não só quando a rota é chamada.
Object.values(CONTRACT_ROUTES).forEach(schemaFor);
