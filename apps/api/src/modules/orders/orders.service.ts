import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, lt, lte, sql } from 'drizzle-orm';
import type { Principal, RequestContext } from '../../platform/auth/decorators.js';
import { hmacHex } from '../../platform/crypto/crypto.js';
import type { Env } from '../../platform/config/env.js';
import { capOldest } from '../../platform/bounded.js';
import { DRIZZLE, type Db, type Tx } from '../../platform/database/database.module.js';
import { AppError, errors } from '../../platform/http/app-error.js';
import { decodeCursor, encodeCursor, parseLimit, timestampCursorBefore, timestampOrderDesc, type Page } from '../../platform/http/pagination.js';
import { safeErrorMessage } from '../../platform/logging/mask.js';
import { presentAddress } from '../addresses/index.js';
import { AuditService, FeatureFlagsService, MaintenanceService, ParametersService, TestAccessService } from '../admin/index.js';
import { CartService } from '../cart/index.js';
import { carts, cartItems } from '../cart/db/schema.js';
import { couponRedemptions, coupons, FraudService, ReservationService, type FraudIdentifier } from '../campaigns/index.js'; // DT-108: `coupons` e `coupon_redemptions` do cupom LEGADO ainda são lidos aqui; o de campanha reserva pela porta
import { InventoryService } from '../catalog/index.js';
import { ExposureLimitService } from '../stores/index.js';
import { couriers, DeliveriesService, type Delivery, type DeliveryActor, type DeliveryListener, type DeliveryStatus } from '../logistics/index.js';
import { computeOrderFinance, LedgerService, type OrderFinance } from '../finance/index.js';
import { IdempotencyService } from '../idempotency/index.js';
import { MediaService } from '../media/index.js';
import { mediaAssets } from '../media/db/schema.js';
import { ADMIN_REFUND_KEY_PREFIX, PaymentsService, type ManualRefundCap, type PaymentAttempt, type PaymentListener } from '../payments/index.js';
import type { PaymentStatus } from '../payments/db/schema.js';
import type { ProviderPayment } from '../payments/payment-provider.js';
import { stores } from '../stores/db/schema.js';
import { users } from '../identity/db/schema.js';
import { paymentAttempts } from '../payments/db/schema.js';
import { orderCancelRequests, orderEvents, orderItems, orders } from './db/schema.js';
import { DAY_MS, windowDays } from '../exchanges/domain/eligibility.js';
import { etaOfOrder } from './domain/eta-view.js';
import { lateStateOf } from './domain/late.js';
import { ACTIVE_STATUSES, canTransition, customerActions, PAID_STATUSES, refundDueOnCancel, type CustomerAction, type OrderActor, type OrderStatus } from './domain/state.js';
import { OrderEventBus, type OrderEvent } from './order-events.bus.js';
import { generateOrderNumber, generatePickupCode } from './order-number.js';

export type OrderRow = typeof orders.$inferSelect;
export type OrderItemRow = typeof orderItems.$inferSelect;

export interface CreateOrderInput {
  mode: 'delivery' | 'pickup';
  addressId?: string | undefined;
  cartRevision: number;
  /** `on_delivery` = pagar na entrega/retirada direto à loja (ADR-021), só com `pagamento_no_app` desligado. */
  paymentMethod: 'pix' | 'card' | 'on_delivery';
  /** SEC-147, obrigatório: total que o cliente viu; se divergir, o servidor responde `CART_CHANGED` (frete ou desconto mudaram). */
  expectedTotalCents: number;
  card?: { token: string; installments: number; paymentMethodId?: string | undefined; issuerId?: string | undefined } | undefined;
  payerDocument?: string | undefined;
  /**
   * WB-261 (F6a): o FIM da faixa de chegada (ISO) que o cliente viu na sacola. Só na entrega e opcional (app antigo não manda e não é
   * conferido). Se o fim calculado agora for mais de `ETA_WORSE_TOLERANCE_MIN` depois dele: 409 `ETA_CHANGED` com a faixa nova e nenhum pedido.
   */
  acceptedEtaToAt?: string | undefined;
}

/**
 * Quanto o fim da faixa pode ser mais tarde que o aceito sem o cliente ver diferença: o relógio do app arredonda a faixa de 5 em 5 min e o horário
 * da faixa é "agora + minutos", então ele anda sozinho enquanto o cliente decide (e entre o aviso e o reenvio). Sem folga, TODO pedido daria
 * `ETA_CHANGED`. `[HIPÓTESE]`: a RN/PRD diz "qualquer diferença"; isso só é possível comparando minutos, e o contrato decidido pelo CEO compara horário.
 */
export const ETA_WORSE_TOLERANCE_MIN = 5;

type Money = { amount: number; currency: 'BRL' };
const money = (amount: number): Money => ({ amount, currency: 'BRL' });
/** SEC-235: acima disto, faltas registradas por uma loja em 7 dias geram alerta. */
const STORE_ABSENCES_ALERT_AFTER = 3;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Ações do cliente que a API implementa (todas as do contrato). `rate` e `request_exchange` dependem do PRAZO contado da entrega (`deliveredAt`,
 * DEC-062/WB-262), não só do estado: entram em `allowedActionsOf`, que olha o relógio. Antes ficavam de fora desta lista e o app nunca mostrava
 * "Avaliar" nem "Pedir troca" num pedido entregue.
 */
const IMPLEMENTED_ACTIONS: readonly CustomerAction[] = ['cancel', 'request_cancel', 'contact_store', 'report_not_received', 'rate', 'request_exchange'];
/** Ações condicionadas a um prazo: o estado sozinho não basta. */
const WINDOWED_ACTIONS: readonly CustomerAction[] = ['rate', 'request_exchange'];
/** WB-259 C2 (RN-08): prazo do estorno por meio, texto fixo e sem data prometida. `[HIPÓTESE; HIP-P09]`: jurídico decide em J16. */
export const REFUND_DEADLINE_TEXT = {
  pix: 'Volta para a conta que pagou o PIX. Costuma levar até 1 dia útil.',
  card: 'Aparece na fatura do cartão em até 2 faturas, conforme o seu banco.',
} as const;
/** B.1: "não recebi meu pedido" também vale por 48 h depois de marcado como entregue. */
const NOT_RECEIVED_WINDOW_MS = 48 * 3_600_000;

/** Texto seguro por motivo de recusa (nunca o texto cru do provedor). */
const DECLINE_TEXT: Record<string, string> = {
  insufficient_funds: 'Saldo insuficiente no cartão. Tente outro cartão ou pague com PIX.',
  invalid_card: 'Não foi possível usar este cartão. Confira os dados ou use outro.',
  rejected_by_issuer: 'O banco recusou o pagamento. Tente outro cartão ou pague com PIX.',
};
const declineText = (reason: string | null): string => DECLINE_TEXT[reason ?? ''] ?? 'O pagamento não foi aprovado. Tente outro cartão ou pague com PIX.';

/** Cartão: 3DS pode demorar; o pedido espera até aqui antes de expirar (HIP, a validar no sandbox). */
const CARD_PAYMENT_WINDOW_MIN = 30;
/** Folga antes de a varredura expirar pedido cuja tentativa de pagamento ficou sem resposta. */
const ORPHAN_GRACE_MS = 2 * 60_000;
/** Cancelamento por culpa da loja no índice de cancelamento (RN-08); o texto sai do timeout de aceite. */
const STORE_TIMEOUT_REASON = 'A loja não respondeu a tempo';
/** Amostra mínima (pedidos pagos em 30 dias) para o alerta de índice de cancelamento da loja. */
export const MIN_ORDERS_FOR_CANCEL_ALERT = 10;

interface CloseOrderOptions {
  /** `false`: encerra sem agendar estorno (o admin já estornou tudo ou escolheu não estornar). */
  refund?: boolean;
  /** Estorno agendado por operador sem perfil de super admin conta no limite acumulado (SEC-142). */
  manualCap?: ManualRefundCap;
  refundKey?: string;
  ctx?: RequestContext;
  /** WB-253: cancelamento do cliente por atraso da entrega vale em qualquer estado pago antes da saída (a regra é o atraso, não a tabela). */
  skipTransitionCheck?: boolean;
  /** RN-T09: registra o não comparecimento (só em pedido direto). */
  noShow?: 'pickup_expired' | 'nobody_home';
}

interface PendingRefund {
  attemptId: string;
  amountCents: number;
  reason: string;
  key: string;
}

/**
 * Pedido (RN-05 a RN-08). O servidor decide tudo: o app envia só a revisão da sacola e a forma de pagamento. A transição
 * de estado, o estoque, o cupom, o ledger e o estorno agendado acontecem na MESMA transação; o que fala com o provedor
 * ou com o cliente (estorno, push) roda depois do commit e é recuperável (intenção de estorno + conciliação).
 */
@Injectable()
export class OrdersService implements OnModuleInit, OnApplicationBootstrap, OnApplicationShutdown, PaymentListener, DeliveryListener {
  private readonly logger = new Logger(OrdersService.name);
  private timers: NodeJS.Timeout[] = [];
  /** Eventos do pedido gerados dentro da transação do pagamento; saem no `afterTransition` (depois do commit). */
  private readonly pendingEvents = new Map<string, OrderEvent[]>();
  /** Tentativas cujo valor, loja ou vínculo não batem com o pedido (SEC-134): tratadas no `afterTransition`. */
  private readonly rejectedAttempts = new Set<string>();

  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly cart: CartService,
    private readonly payments: PaymentsService,
    private readonly inventory: InventoryService,
    private readonly ledger: LedgerService,
    private readonly idempotency: IdempotencyService,
    private readonly params: ParametersService,
    private readonly flags: FeatureFlagsService,
    private readonly maintenance: MaintenanceService,
    private readonly media: MediaService,
    private readonly exposure: ExposureLimitService,
    private readonly deliveries: DeliveriesService,
    private readonly audit: AuditService,
    private readonly reservations: ReservationService,
    private readonly fraud: FraudService,
    readonly bus: OrderEventBus,
    private readonly testAccess: TestAccessService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onModuleInit(): void {
    this.payments.registerListener(this);
    this.deliveries.registerListener(this);
  }

  /** Varredura de PIX vencido e de timeout de aceite. Desligada em teste e na CLI (os testes chamam `sweep`). */
  onApplicationBootstrap(): void {
    if (process.env.NODE_ENV === 'test' || process.env.WEBAG_CLI === '1') return;
    this.timers.push(setInterval(() => void this.sweep().catch((e: Error) => this.logger.error(e.message)), 20_000).unref());
  }

  onApplicationShutdown(): void {
    this.timers.forEach(clearInterval);
  }

  // =================================================================== criação

  /** `created` distingue 201 (novo) de 200 (repetição com a mesma `Idempotency-Key` e o mesmo corpo). */
  async create(principal: Principal, input: CreateOrderInput, idempotencyKey: string, request?: RequestContext): Promise<{ created: boolean; orderId: string }> {
    let created = false;
    // A-03: `acceptedEtaToAt` anda com o relógio a cada refetch da sacola no app (a faixa é recalculada); fora da impressão digital da chave, a repetição do
    // MESMO pedido (3G, toque duplo) devolve o pedido já criado em vez de 409 IDEMPOTENCY_KEY_REUSED. A conferência ETA_CHANGED roda só na criação.
    const fingerprint: Partial<CreateOrderInput> = { ...input };
    delete fingerprint.acceptedEtaToAt;
    const result = await this.idempotency.run(
      `order:${principal.userId}`,
      idempotencyKey,
      fingerprint,
      async () => {
        created = true;
        return { orderId: await this.createOnce(principal, input, request) };
      },
      // I1: só `PAYMENT_DECLINED` (pedido já aberto e encerrado) é definitivo; loja fechada, estoque, 429 e cupom reavaliam na repetição.
      { reusedStatus: 409, keepError: (e) => e.code === 'PAYMENT_DECLINED' },
    );
    return { created, orderId: result.orderId };
  }

  private async createOnce(principal: Principal, input: CreateOrderInput, request?: RequestContext): Promise<string> {
    await this.maintenance.assertNewOrdersAllowed(); // WB-121: modo manutenção recusa pedido NOVO (a repetição de um pedido já criado volta pela idempotência, antes daqui)
    await this.testAccess.assertCanOrder(principal.userId); // SEC-234: teste fechado (403 NOT_INVITED)
    if (input.mode === 'delivery' && !input.addressId) throw errors.unprocessable('ADDRESS_REQUIRED', 'Escolha o endereço de entrega');
    if (input.paymentMethod === 'card' && !input.card) throw errors.validation([{ field: 'card', message: 'Informe o cartão.' }]);
    const direct = input.paymentMethod === 'on_delivery';
    const inApp = await this.flags.paymentInApp();
    if (direct === inApp) {
      throw errors.conflict('PAYMENT_UNAVAILABLE', 'Forma de pagamento indisponível', inApp ? 'Escolha PIX ou cartão.' : 'Nesta fase você paga na entrega ou na retirada, direto à loja.');
    }
    // WB-400 C6 / WB-404: sem cobrança, o e-mail confirmado é o piso contra pedido de conta descartável.
    if (direct && !principal.emailVerified) throw errors.unprocessable('EMAIL_UNVERIFIED', 'Confirme seu e-mail', { detail: 'Falta confirmar seu e-mail para fazer o pedido.' });
    const { view, quote } = await this.cart.quote(principal, { mode: input.mode, addressId: input.addressId });
    if (!quote) throw errors.unprocessable('EMPTY_CART', 'Sacola vazia');
    if (quote.inApp === direct) throw errors.conflict('CART_CHANGED', 'O modo de pagamento mudou', 'Confira a sacola de novo.', { changes: [], cart: view });

    // ---- conferência (RN-05): nada é cobrado sem o cliente ter visto o valor
    const changes = quote.changes.map((c) => checkoutChange(c));
    if (quote.cartRevision !== input.cartRevision || changes.length > 0) {
      throw errors.conflict('CART_CHANGED', 'Sua sacola mudou', 'Confira os valores antes de pagar.', { changes, cart: view });
    }
    if (input.expectedTotalCents !== quote.result.totalCents) {
      // Cupom que deixou de valer (esgotou, venceu) ou frete grátis: mudou o desconto; senão, mudou a taxa de entrega.
      const couponLost = view.coupon !== null && !view.coupon.applied;
      const kind = couponLost || quote.result.deliveryFeeCents === 0 ? 'DISCOUNT_CHANGED' : 'DELIVERY_FEE_CHANGED';
      throw errors.conflict('CART_CHANGED', 'O valor mudou', 'Confira o novo total antes de pagar.', { changes: [{ kind, fromCents: input.expectedTotalCents, toCents: quote.result.totalCents }], cart: view });
    }
    await this.assertBlockers(quote);
    // WB-261 C3: faixa que tira a loja do alcance já saiu acima (OUT_OF_RANGE, antes de chegar aqui); só a que piorou e continua dentro avisa.
    if (input.mode === 'delivery' && input.acceptedEtaToAt && quote.eta) {
      const accepted = new Date(input.acceptedEtaToAt).getTime();
      const now = new Date();
      const nowEnd = now.getTime() + quote.eta.toMin * 60_000;
      if (nowEnd - accepted > ETA_WORSE_TOLERANCE_MIN * 60_000) {
        throw errors.conflict('ETA_CHANGED', 'O horário mudou', 'O horário de chegada ficou mais tarde. Confira o novo horário antes de pagar.', { eta: { fromAt: new Date(now.getTime() + quote.eta.fromMin * 60_000).toISOString(), toAt: new Date(nowEnd).toISOString() } });
      }
    }
    if (input.paymentMethod !== 'on_delivery' && this.payments.provider.requiresPayerDocument?.(input.paymentMethod) && !input.payerDocument) {
      throw errors.unprocessable('PAYER_DOCUMENT_REQUIRED', 'Informe o CPF', { detail: 'O pagamento exige o CPF do pagador.' });
    }

    // ---- conta financeira (a mesma da sacola; snapshot no pedido)
    const finance = this.financeOf(quote);
    if (finance.totalCents !== quote.result.totalCents) throw new Error(`total do pedido (${finance.totalCents}) diferente da sacola (${quote.result.totalCents})`);

    const pixMinutes = await this.params.getNumber('pix_expiracao_min');
    // Pedido direto não espera pagamento: não há o que expirar.
    const paymentExpiresAt = direct ? null : new Date(Date.now() + (input.paymentMethod === 'pix' ? pixMinutes : CARD_PAYMENT_WINDOW_MIN) * 60_000);
    // v1.1 R2 (SEC-225/226): identificadores do antifraude em HMAC (conta e e-mail normalizado, TODOS os aparelhos das sessões, CEP + número sem complemento, documento informado).
    // Calculados FORA da transação (leitura das sessões); só os HMACs entram na transação.
    const identifiers = quote.campaign
      ? this.fraud.identifiersOf({ userId: principal.userId, email: principal.email, deviceIds: await this.fraud.deviceIdsOf(principal.userId, request?.deviceId ?? null), address: input.mode === 'delivery' && quote.address ? { cep: quote.address.cep, number: quote.address.number } : null, payerDocument: input.payerDocument ?? null })
      : [];
    const { order, event } = await this.insertOrder(principal, input, quote, finance, paymentExpiresAt, identifiers, request?.deviceId ?? null);
    // ADR-021: o pedido direto já nasceu `received` (estoque baixado, sacola vazia) na transação; nenhum provedor é chamado.
    if (event) {
      await this.bus.emit(event);
      return order.id;
    }

    // ---- pagamento no provedor (fora da transação)
    let attempt: PaymentAttempt;
    try {
      attempt = await this.payments.createPayment({
        externalReference: order.id,
        method: input.paymentMethod as 'pix' | 'card',
        amountCents: order.totalCents,
        storeId: order.storeId,
        applicationFeeCents: order.applicationFeeCents,
        installments: input.card?.installments ?? 1,
        ...(input.card ? { cardToken: input.card.token, card: { paymentMethodId: input.card.paymentMethodId, issuerId: input.card.issuerId } } : {}),
        payer: { email: principal.email, ...(input.payerDocument ? { document: input.payerDocument } : {}) },
      });
    } catch (error) {
      await this.abandon(order.id, 'Pagamento não pôde ser iniciado');
      if (error instanceof AppError && error.getStatus() < 500 && error.code !== 'PROVIDER_TIMEOUT') throw error;
      throw new AppError(503, 'PAYMENT_PROVIDER_UNAVAILABLE', 'Pagamento indisponível', { detail: 'Não cobramos nada. Tente de novo em instantes.', retryAfterSeconds: 5 });
    }

    const [after] = await this.db.select().from(orders).where(eq(orders.id, order.id));
    if (after?.status === 'expired' && (attempt.status === 'declined' || attempt.status === 'cancelled')) {
      throw errors.unprocessable('PAYMENT_DECLINED', 'Pagamento recusado', { detail: declineText(attempt.declineReason) });
    }
    await this.db.transaction(async (tx) => {
      await tx.update(orders).set({ paymentAttemptId: attempt.id }).where(and(eq(orders.id, order.id), isNull(orders.paymentAttemptId)));
      // Sacola esvazia só com o pagamento em andamento: cartão recusado deixa a sacola para tentar de novo.
      await tx.delete(cartItems).where(eq(cartItems.cartId, quote.cartId));
      await tx.update(carts).set({ storeId: null, couponId: null, revision: sql`${carts.revision} + 1`, updatedAt: new Date() }).where(eq(carts.id, quote.cartId));
    });
    return order.id;
  }

  /**
   * SEC-131 / SEC-064 / DEC-014, sob trava da conta (criações simultâneas da mesma conta se enfileiram): teto de pedidos
   * aguardando pagamento, de PIX por hora e, sem e-mail confirmado, de pedidos pagos + pendentes.
   */
  private async assertAccountLimits(tx: Tx, principal: Principal, paymentMethod: 'pix' | 'card'): Promise<void> {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`order-create:${principal.userId}`}))`);
    const [pending] = await tx.select({ n: count() }).from(orders).where(and(eq(orders.userId, principal.userId), eq(orders.status, 'awaiting_payment')));
    const pendingCount = pending?.n ?? 0;
    if (pendingCount >= (await this.params.getNumber('pedidos_pendentes_max'))) {
      throw new AppError(429, 'TOO_MANY_PENDING_ORDERS', 'Você já tem pedidos aguardando pagamento', { detail: 'Pague ou cancele o pedido em aberto antes de fazer outro.', retryAfterSeconds: 60 });
    }
    if (paymentMethod === 'pix') {
      const [pix] = await tx
        .select({ n: count() })
        .from(orders)
        .where(and(eq(orders.userId, principal.userId), eq(orders.paymentMethod, 'pix'), sql`${orders.createdAt} > now() - interval '1 hour'`));
      if ((pix?.n ?? 0) >= (await this.params.getNumber('pix_hora_max'))) {
        throw new AppError(429, 'TOO_MANY_PIX_ORDERS', 'Muitos pedidos com PIX em pouco tempo', { detail: 'Tente de novo em alguns minutos.', retryAfterSeconds: 300 });
      }
    }
    if (principal.emailVerified) return;
    const blocksAll = await this.flags.isEnabled('confirmacao_email_bloqueia_compra');
    const [paid] = await tx.select({ n: count() }).from(orders).where(and(eq(orders.userId, principal.userId), inArray(orders.status, [...PAID_STATUSES])));
    if (blocksAll || (paid?.n ?? 0) + pendingCount >= (await this.params.getNumber('email_nao_confirmado_pedidos_max'))) {
      throw errors.unprocessable('EMAIL_UNVERIFIED', 'Confirme seu e-mail', { detail: 'Falta confirmar seu e-mail para pagar.' });
    }
  }

  private directLimitError(maxCents: number): AppError {
    const reais = (maxCents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    return errors.unprocessable('DIRECT_ORDER_LIMIT', 'Pedido acima do limite', { detail: `No período de teste o pedido vai até ${reais}.` });
  }

  /**
   * WB-404 / RN-T08 e T09: antiabuso do pedido sem cobrança, sob travas em ordem fixa (conta, endereço e aparelho): 2 pedidos simultâneos
   * para a última vaga, só 1 passa. Bloqueio por não comparecimento em 30 dias; teto de abertos por conta, endereço e aparelho; teto de valor.
   */
  private async assertDirectLimits(tx: Tx, userId: string, storeId: string, addressKey: string | null, deviceHash: string | null, totalCents: number): Promise<void> {
    const keys = [`order-create:${userId}`, ...(addressKey ? [`direct-addr:${addressKey}`] : []), ...(deviceHash ? [`direct-dev:${deviceHash}`] : [])].sort();
    for (const key of keys) await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${key}))`);
    const [blockAt, maxOpen, maxCents] = await Promise.all([this.params.getNumber('nao_comparecimento_bloqueio'), this.params.getNumber('pedidos_abertos_sem_pagamento_max'), this.params.getNumber('pedido_sem_pagamento_max_cents')]);
    if (totalCents > maxCents) throw this.directLimitError(maxCents);
    // SEC-235: o bloqueio automático vale só na loja que registrou as faltas; bloquear a conta inteira é decisão do admin (`users:block`).
    if ((await this.noShowCount(userId, tx, storeId)) >= blockAt) {
      const [last] = await tx.select({ id: orders.id }).from(orders).where(and(eq(orders.userId, userId), eq(orders.storeId, storeId), isNotNull(orders.noShowAt), isNull(orders.noShowWaivedAt))).orderBy(desc(orders.noShowAt)).limit(1);
      throw new AppError(422, 'ORDERS_BLOCKED', 'Pedidos bloqueados nesta loja', { detail: 'Esta loja registrou que você não recebeu pedidos anteriores. Você pode pedir em outras lojas ou abrir o pedido e pedir uma revisão.', ...(last ? { extensions: { orderId: last.id } } : {}) });
    }
    const open = and(eq(orders.settlement, 'direct'), inArray(orders.status, [...ACTIVE_STATUSES]));
    const scopes = [eq(orders.userId, userId), ...(addressKey ? [eq(orders.directAddressKey, addressKey)] : []), ...(deviceHash ? [eq(orders.directDeviceHash, deviceHash)] : [])];
    for (const scope of scopes) {
      const [row] = await tx.select({ n: count() }).from(orders).where(and(scope, open));
      if ((row?.n ?? 0) < maxOpen) continue;
      // Só o pedido do PRÓPRIO cliente vai no erro (o limite por endereço ou aparelho não revela pedido de outra conta).
      const [mine] = await tx.select({ id: orders.id }).from(orders).where(and(eq(orders.userId, userId), open)).orderBy(desc(orders.createdAt)).limit(1);
      throw new AppError(409, 'OPEN_ORDER_LIMIT', 'Você já tem pedidos em andamento', { detail: 'Conclua ou cancele um para pedir de novo.', ...(mine ? { extensions: { orderId: mine.id } } : {}) });
    }
    // DEC-162: teto em 24 h por conta, em qualquer estado (cancelar e pedir de novo não zera). Depois dos tetos de abertos, que têm saída imediata.
    const [today] = await tx.select({ n: count() }).from(orders).where(and(eq(orders.userId, userId), eq(orders.settlement, 'direct'), sql`${orders.createdAt} > now() - interval '24 hours'`));
    if ((today?.n ?? 0) >= (await this.params.getNumber('pedidos_sem_pagamento_dia_max'))) {
      throw new AppError(429, 'DAILY_ORDER_LIMIT', 'Limite de pedidos do dia', { detail: 'Você chegou ao limite de pedidos em 24 horas neste teste. Sua sacola continua salva: tente de novo mais tarde.', retryAfterSeconds: 3600 });
    }
  }

  /** Não comparecimentos que ainda contam (últimos 30 dias, não desfeitos pelo admin). */
  async noShowCount(userId: string, exec: Db | Tx, storeId: string): Promise<number> {
    const [row] = await exec.select({ n: count() }).from(orders).where(and(eq(orders.userId, userId), eq(orders.storeId, storeId), isNull(orders.noShowWaivedAt), sql`${orders.noShowAt} > now() - interval '30 days'`));
    return row?.n ?? 0;
  }

  private async assertBlockers(quote: NonNullable<Awaited<ReturnType<CartService['quote']>>['quote']>): Promise<void> {
    const blockers = quote.blockers;
    if (blockers.includes('STORE_CLOSED')) throw errors.conflict('STORE_CLOSED', 'Loja fechada', 'A loja está fechada agora.', { opensAt: quote.opening.opensAt });
    const map: [string, string, string][] = [
      ['EMPTY', 'EMPTY_CART', 'Sacola vazia'],
      ['STORE_UNAVAILABLE', 'ITEM_UNAVAILABLE', 'Loja indisponível'],
      ['ITEM_UNAVAILABLE', 'ITEM_UNAVAILABLE', 'Item indisponível'],
      ['BELOW_MINIMUM', 'BELOW_MINIMUM', 'Pedido abaixo do mínimo'],
      ['OUT_OF_RANGE', 'OUT_OF_RANGE', 'Fora da área de entrega'],
      ['LOGISTICS_CLOSED', 'LOGISTICS_CLOSED', 'Entrega indisponível agora'], // BUG-016: fora do horário ou pausada; só retirada
      ['NEEDS_ADDRESS', 'ADDRESS_REQUIRED', 'Escolha o endereço de entrega'],
      ['PICKUP_UNAVAILABLE', 'PICKUP_UNAVAILABLE', 'Retirada indisponível'],
      ['ABOVE_MAX_ORDER', 'ABOVE_MAX_ORDER', 'Pedido acima do limite'],
      ['DELIVERY_UNAVAILABLE', 'DELIVERY_UNAVAILABLE', 'Esta loja não entrega'],
    ];
    for (const [blocker, code, title] of map) if (blockers.includes(blocker as never)) throw errors.unprocessable(code, title);
    if (blockers.includes('ABOVE_TEST_LIMIT')) throw this.directLimitError(await this.params.getNumber('pedido_sem_pagamento_max_cents'));
    if (blockers.includes('NEW_STORE_LIMIT')) {
      const limit = await this.exposure.forStore(quote.store.id);
      const reais = ((limit.maxOrderCents ?? 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
      throw errors.unprocessable('NEW_STORE_LIMIT', 'Pedido acima do limite da loja nova', { detail: `Esta loja é nova e, por enquanto, aceita pedidos de até ${reais}.` });
    }
  }

  /** Cupom da loja reduz a base da comissão; cupom da plataforma e frete grátis são custo da Webag, limitados à `application_fee` (DEC-016, DEC-036). */
  private financeOf(quote: NonNullable<Awaited<ReturnType<CartService['quote']>>['quote']>): OrderFinance {
    const { result, coupon } = quote;
    let storeCoupon = 0;
    let platform = 0;
    const delivery = result.deliveryFeeCents;
    if (quote.campaign) {
      // R10: a conta da campanha (loja e Webag) vem da função pura de `campaigns`; `coupon_reservations` grava exatamente estes dois números.
      storeCoupon = quote.campaign.storeCents;
      platform = quote.campaign.webagCents;
    } else if (coupon) {
      // DEC-036a: o frete é da Webag; cupom de frete grátis (e todo cupom da plataforma) é custo dela e sai da `application_fee`.
      if (coupon.scope === 'platform' || coupon.kind === 'free_shipping') platform = result.discountCents;
      else storeCoupon = result.discountCents;
    }
    const finance = computeOrderFinance({
      items: quote.priced.map((i) => ({ subtotalCents: i.quantity * i.unitPriceCents, pctBp: i.commissionPctBp })),
      storeCouponCents: storeCoupon,
      platformDiscountCents: platform,
      deliveryFeeCents: delivery,
      serviceFeeCents: result.serviceFeeCents,
    });
    // RN-T04: no modo direto a comissão é calculada igual (e congelada), mas não há split nem receita: nada vai ao provedor nem ao ledger.
    return quote.inApp ? finance : { ...finance, applicationFeeCents: 0, platformRevenueCents: 0 };
  }

  private async insertOrder(principal: Principal, input: CreateOrderInput, quote: NonNullable<Awaited<ReturnType<CartService['quote']>>['quote']>, finance: OrderFinance, paymentExpiresAt: Date | null, identifiers: FraudIdentifier[], deviceId: string | null): Promise<{ order: OrderRow; event: OrderEvent | null }> {
    const direct = !quote.inApp;
    // SEC-240: HMAC com chave dedicada (separação de domínio); o gatilho do banco apaga as duas colunas quando o pedido chega a um estado final.
    const antiAbuseKey = (domain: 'address' | 'device', value: string): string => hmacHex(this.config.get('COUPON_FRAUD_HMAC_KEY', { infer: true }), `direct-order-${domain}:${value}`);
    const directAddressKey = direct && input.mode === 'delivery' && quote.address ? antiAbuseKey('address', `${quote.address.cep}|${quote.address.number.trim().toLowerCase().replace(/\s+/g, '')}`) : null;
    const directDeviceHash = direct && deviceId ? antiAbuseKey('device', deviceId) : null;
    const lines = quote.priced.map((i) => ({ variantId: i.variantId, quantity: i.quantity }));
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        return await this.db.transaction(async (tx) => {
          // R5 (DT-100): a trava da campanha serializa os pedidos dela; 3 s de espera no máximo, depois 503 `SERVICE_BUSY` (nada reservado, nada cobrado).
          if (quote.campaign) await tx.execute(sql`set local lock_timeout = '3s'`);
          if (input.paymentMethod === 'on_delivery') await this.assertDirectLimits(tx, principal.userId, quote.store.id, directAddressKey, directDeviceHash, finance.totalCents);
          else await this.assertAccountLimits(tx, principal, input.paymentMethod);
          const [cart] = await tx.select().from(carts).where(eq(carts.id, quote.cartId)).for('update');
          if (!cart || cart.revision !== input.cartRevision) throw errors.conflict('CART_CHANGED', 'Sua sacola mudou', 'Confira os valores antes de pagar.');
          // I5 / SEC-148: a revisão é "consumida" na mesma transação do pedido; a criação concorrente (outra chave, outro aparelho)
          // enxerga a revisão nova sob a trava e recebe CART_CHANGED, em vez de gerar 2 pedidos e 2 cobranças.
          await tx.update(carts).set({ revision: sql`${carts.revision} + 1`, updatedAt: new Date() }).where(eq(carts.id, quote.cartId));
          const pickupDigits = input.mode === 'pickup' ? await this.params.getNumber('codigo_retirada_digitos') : 4;
          // Código que o cliente informa para receber: retirada sempre; entrega só quando é a própria loja que leva.
          const needsCode = input.mode === 'pickup' || direct;
          const payerDocumentHash = input.payerDocument ? this.cart.payerDocumentHash(input.payerDocument) : null;
          if (quote.coupon && quote.campaign) {
            // B1: passo 3 da ordem global de travas (ANTES do estoque): advisory por HMAC da chave atual, em ordem fixa, só na primeira compra. A campanha trava DEPOIS do estoque e do pedido.
            await this.reservations.prepare(tx, { firstPurchase: quote.coupon.firstPurchaseOnly, identifiers });
            if (quote.coupon.firstPurchaseOnly) {
              // SEC-225: pedidos pagos ANTES da R2 não têm claim; a conferência do v1.0 (conta, telefone, aparelho, endereço, documento) continua como checagem ADICIONAL por 12 meses (DT-109).
              const taken = await this.cart.hasTakenFirstPurchase(principal.userId, { address: input.mode === 'delivery' && quote.address ? { cep: quote.address.cep, number: quote.address.number, complement: quote.address.complement } : null, documentHash: payerDocumentHash });
              if (taken) throw errors.unprocessable('COUPON_FIRST_PURCHASE_ONLY', 'Cupom só para a primeira compra', { detail: 'Este cupom é só para a primeira compra.' });
            }
          } else if (quote.coupon) {
            await this.claimCoupon(tx, quote.coupon.id, principal.userId, quote.coupon.maxUses, quote.coupon.perCustomerLimit);
            // SEC-170: sob a trava do cupom (pedidos simultâneos se enfileiram), reconfere a primeira compra já com o documento do
            // pagador e vendo os pedidos não pagos das outras contas. O uso fica reservado a partir deste pedido (resgate abaixo).
            if (quote.coupon.firstPurchaseOnly) {
              const taken = await this.cart.hasTakenFirstPurchase(principal.userId, { address: input.mode === 'delivery' && quote.address ? { cep: quote.address.cep, number: quote.address.number, complement: quote.address.complement } : null, documentHash: payerDocumentHash });
              if (taken) throw errors.unprocessable('COUPON_FIRST_PURCHASE_ONLY', 'Cupom só para a primeira compra', { detail: 'Este cupom é só para a primeira compra e já foi usado por você, neste endereço, telefone, aparelho ou documento.' });
            }
          }
          try {
            await this.inventory.reserve(tx, lines);
          } catch (error) {
            if (error instanceof AppError && error.code === 'STOCK_CONFLICT') {
              const raw = error.problem.extensions?.variantId;
              const variantId = typeof raw === 'string' ? raw : '';
              const name = quote.priced.find((i) => i.variantId === variantId)?.name;
              throw errors.conflict('STOCK_CONFLICT', 'Acabou o estoque', name ? `Acabou o estoque de ${name}.` : 'Acabou o estoque de um item.', { variantId });
            }
            throw error;
          }
          const { store, settings, address } = quote;
          const [row] = await tx
            .insert(orders)
            .values({
              number: generateOrderNumber(),
              userId: principal.userId,
              storeId: store.id,
              mode: input.mode,
              cartRevision: input.cartRevision,
              address: input.mode === 'delivery' && address ? { ...presentAddress(address) } : null,
              // DEC-053: o ETA do endereço (recalculado agora, na criação) fica gravado; a faixa em relógio nasce da criação e
              // é reancorada no pagamento (`markPaid`). Retirada não tem ETA de entrega.
              etaMinMinutes: quote.eta ? quote.eta.fromMin : settings.etaMinMinutes,
              etaMaxMinutes: quote.eta ? quote.eta.toMin : settings.etaMaxMinutes,
              etaFromAt: input.mode === 'delivery' && quote.eta ? new Date(Date.now() + quote.eta.fromMin * 60_000) : null,
              etaToAt: input.mode === 'delivery' && quote.eta ? new Date(Date.now() + quote.eta.toMin * 60_000) : null,
              pickup: input.mode === 'pickup' ? { address: settings.pickupUseStoreAddress ? storeAddressLine(store) : (settings.pickupAddress ?? storeAddressLine(store)), instructions: settings.pickupInstructions, prepMinMinutes: settings.pickupPrepMinMinutes, prepMaxMinutes: settings.pickupPrepMaxMinutes } : null,
              pickupCode: needsCode ? generatePickupCode(pickupDigits) : null,
              settlement: direct ? 'direct' : 'in_app',
              deliveryBy: direct ? 'store' : 'webag',
              directAddressKey,
              directDeviceHash,
              payerDocumentHash,
              couponId: quote.coupon?.id ?? null,
              couponCode: quote.coupon?.code ?? null,
              subtotalCents: finance.subtotalCents,
              deliveryFeeCents: quote.result.deliveryFeeCents,
              serviceFeeCents: finance.serviceFeeCents,
              discountCents: quote.result.discountCents,
              storeCouponCents: finance.storeCouponCents,
              platformDiscountCents: finance.platformDiscountCents,
              totalCents: finance.totalCents,
              commissionCents: finance.commissionCents,
              applicationFeeCents: finance.applicationFeeCents,
              deliverySnapshot: input.mode === 'delivery' && quote.deliverySnapshot ? ({ ...quote.deliverySnapshot, eta: quote.eta }) : null,
              // I4: o desconto de frete grátis não reduz o item (e o frete devolvido numa troca é só o que o cliente pagou).
              finance: {
                ...finance,
                platformDiscountCapped: finance.platformDiscountCapped || quote.result.platformDiscountCapped,
                itemDiscountCents: quote.coupon?.kind === 'free_shipping' ? 0 : quote.result.discountCents,
                deliveryDiscountCents: quote.coupon?.kind === 'free_shipping' ? quote.result.discountCents : 0,
              },
              paymentMethod: input.paymentMethod,
              exchangeVoluntaryDays: settings.voluntaryExchangeDays,
              exchangeCollectionFeeCents: settings.collectionFeeCents,
              exchangePolicyVersion: settings.exchangePolicyVersion,
              paymentExpiresAt,
            })
            .returning();
          if (!row) throw new Error('pedido não criado');
          await tx.insert(orderItems).values(
            quote.priced.map((i) => ({
              orderId: row.id,
              productId: i.productId,
              variantId: i.variantId,
              categoryId: i.categoryId,
              name: i.name,
              attributes: i.attributes,
              image: i.image,
              quantity: i.quantity,
              unitPriceCents: i.unitPriceCents,
              lineTotalCents: i.quantity * i.unitPriceCents,
              commissionPctBp: i.commissionPctBp,
            })),
          );
          if (!direct) await tx.insert(orderEvents).values({ orderId: row.id, fromStatus: null, toStatus: 'awaiting_payment', actor: 'customer', actorUserId: principal.userId });
          if (quote.coupon) await tx.insert(couponRedemptions).values({ couponId: quote.coupon.id, userId: principal.userId, orderId: row.id, discountCents: quote.result.discountCents });
          if (quote.coupon && quote.campaign) {
            // Passos 5 a 8 da ordem global: campanha, adesão, dia e mês, reserva e diário, na MESMA transação do pedido (C-CUP-02). Falhou: nada fica reservado.
            await tx.update(orders).set({ campaignId: quote.campaign.campaignId, couponSnapshot: { funding: quote.campaign.funding, grossCents: quote.campaign.grossCents, storeCents: quote.campaign.storeCents, webagCents: quote.campaign.webagCents, webagCutCents: quote.campaign.webagCutCents, marginCents: quote.campaign.marginCents, applicationFeeCents: quote.campaign.applicationFeeCents, minimumTotalApplied: quote.campaign.minimumTotalApplied } }).where(eq(orders.id, row.id));
            await this.reservations.reserve(tx, {
              orderId: row.id,
              userId: principal.userId,
              campaignId: quote.campaign.campaignId,
              store: { id: store.id, cityId: store.addressCityId ?? null, categoryId: store.mainCategoryId ?? null },
              webagCents: finance.platformDiscountCents,
              storeCents: finance.storeCouponCents,
              quoted: { kind: quote.coupon.kind, value: quote.coupon.value, percentCapCents: quote.coupon.percentCapCents, minOrderCents: quote.coupon.minOrderCents, subtotalCents: finance.subtotalCents },
              identifiers,
              expectedTotalCents: input.expectedTotalCents,
              totalCents: finance.totalCents,
            });
          }
          if (!direct) return { order: row, event: null };
          // ADR-021: sem pagamento a esperar, o pedido é recebido na MESMA transação (nenhum "aguardando pagamento" visível) e a sacola esvazia.
          const now = await this.confirmReceived(tx, row);
          await tx.insert(orderEvents).values({ orderId: row.id, fromStatus: null, toStatus: 'received', actor: 'customer', actorUserId: principal.userId, reason: 'Pedido feito: pagar direto à loja' });
          await tx.delete(cartItems).where(eq(cartItems.cartId, quote.cartId));
          await tx.update(carts).set({ storeId: null, couponId: null, revision: sql`${carts.revision} + 1`, updatedAt: now }).where(eq(carts.id, quote.cartId));
          // `from: awaiting_payment` é o sinal de "pedido novo" para push, e-mail e tempo real (o mesmo do pedido pago).
          return { order: row, event: this.eventOf(row, 'received', 'system', null, now) };
        });
      } catch (error) {
        // Colisão do código curto (raríssima): tenta outro número.
        if (isUniqueViolation(error, 'orders_number_uq')) continue;
        const code = (error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code;
        if (code === '55P03' || code === '40P01') throw new AppError(503, 'SERVICE_BUSY', 'Muita gente usando este cupom', { detail: 'Não cobramos nada. Tente de novo em instantes.', retryAfterSeconds: 2 });
        throw error;
      }
    }
    throw new Error('não foi possível gerar o número do pedido');
  }

  /** Limite do cupom sob trava (RN-09): dois pedidos simultâneos para o último uso, só um passa. */
  private async claimCoupon(tx: Tx, couponId: string, userId: string, maxUses: number | null, perCustomer: number): Promise<void> {
    await tx.select({ id: coupons.id }).from(coupons).where(eq(coupons.id, couponId)).for('update');
    const [uses] = await tx
      .select({
        total: sql<number>`count(*) filter (where ${couponRedemptions.releasedAt} is null)::int`,
        mine: sql<number>`count(*) filter (where ${couponRedemptions.releasedAt} is null and ${couponRedemptions.userId} = ${userId})::int`,
      })
      .from(couponRedemptions)
      .where(eq(couponRedemptions.couponId, couponId));
    if (maxUses !== null && (uses?.total ?? 0) >= maxUses) throw errors.unprocessable('COUPON_EXHAUSTED', 'Cupom esgotado');
    if ((uses?.mine ?? 0) >= perCustomer) throw errors.unprocessable('COUPON_ALREADY_USED', 'Cupom já utilizado');
  }

  /** Pedido que nunca chegou a ser cobrado: expira e devolve estoque e cupom ("nenhum pedido ficou aberto"). */
  private async abandon(orderId: string, reason: string): Promise<void> {
    const events: OrderEvent[] = [];
    await this.db.transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
      if (!order || order.status !== 'awaiting_payment') return;
      const closed = await this.closeOrder(tx, order, 'expired', 'system', reason, null);
      events.push(closed.event);
    });
    for (const event of events) await this.bus.emit(event);
  }

  // =================================================================== transições

  /**
   * Encerra o pedido (cancelado, recusado ou expirado) na transação de quem chama: valida a transição, devolve estoque
   * (reserva ou baixa), libera o cupom, AGENDA o estorno quando já havia pagamento e grava o evento. O estorno em si
   * (chamada ao provedor) sai depois do commit por `finishRefund`.
   */
  async closeOrder(
    tx: Tx,
    order: OrderRow,
    to: 'cancelled' | 'refused' | 'expired',
    actor: OrderActor,
    reason: string | null,
    actorUserId: string | null,
    opts: CloseOrderOptions = {},
  ): Promise<{ event: OrderEvent; refund: PendingRefund | null }> {
    if (!opts.skipTransitionCheck && !canTransition(order.status, to, actor, order.mode, order.deliveryBy)) throw errors.conflict('INVALID_TRANSITION', 'Transição não permitida', `O pedido não pode ir de ${order.status} para ${to}.`);
    const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
    const reserved = items.filter((i) => i.stockState === 'reserved').map((i) => ({ variantId: i.variantId, quantity: i.quantity }));
    const sold = items.filter((i) => i.stockState === 'sold').map((i) => ({ variantId: i.variantId, quantity: i.quantity }));
    if (reserved.length > 0) await this.inventory.release(tx, reserved);
    if (sold.length > 0) await this.inventory.restock(tx, sold);
    await tx.update(orderItems).set({ stockState: 'released' }).where(and(eq(orderItems.orderId, order.id), inArray(orderItems.stockState, ['reserved', 'sold'])));
    await tx.update(couponRedemptions).set({ releasedAt: new Date() }).where(and(eq(couponRedemptions.orderId, order.id), isNull(couponRedemptions.releasedAt)));
    // B1: a reserva da campanha volta DEPOIS do estoque (passo 5 da ordem global), na mesma transação, uma única vez; pedido já pago segue pelo estorno (`syncReservationRefund`).
    await this.reservations.release(tx, order.id, to === 'expired' ? 'expired' : 'cancelled');

    let refund: PendingRefund | null = null;
    if (opts.refund !== false && !order.disputedAt && refundDueOnCancel(order.status) && order.paymentAttemptId) {
      const [attempt] = await tx.select().from(paymentAttempts).where(eq(paymentAttempts.id, order.paymentAttemptId));
      if (attempt) {
        const remaining = attempt.amountCents - (await this.payments.refundedOrPendingCents(tx, attempt.id));
        if (remaining > 0) {
          const key = opts.refundKey ?? `order-close:${order.id}`;
          await this.payments.reserveRefundIntent(tx, attempt.id, remaining, `order_${to}`, key, { actorId: actorUserId, actorRole: opts.ctx?.principal?.adminProfile ?? actor, requestId: opts.ctx?.requestId ?? null }, opts.manualCap);
          refund = { attemptId: attempt.id, amountCents: remaining, reason: `order_${to}`, key };
        }
      }
    }

    // L.4: pedido encerrado com a corrida em aberto (admin cancelando): a corrida acaba junto, na mesma transação.
    if (order.mode === 'delivery' && (order.status === 'ready_for_collection' || order.status === 'out_for_delivery')) {
      this.closingOrders.add(order.id); // a corrida cancelada abaixo não pode cancelar o pedido de novo (BUG-012)
      try {
        await this.deliveries.cancelForOrderInTx(tx, order.id, reason ?? 'Pedido cancelado', { id: actorUserId, role: actor }, opts.ctx ?? { ip: null, userAgent: null, requestId: null, deviceId: null, principal: null });
      } finally {
        this.closingOrders.delete(order.id);
      }
    }

    const now = new Date();
    await tx
      .update(orders)
      .set({ status: to, stockState: 'released', updatedAt: now, ...(to === 'cancelled' || to === 'refused' ? { cancelledAt: now, cancelledBy: actor, cancelReason: reason?.slice(0, 200) ?? null } : {}), ...(opts.noShow && order.settlement === 'direct' ? { noShowAt: now, noShowReason: opts.noShow } : {}) })
      .where(eq(orders.id, order.id));
    await this.supersedeLateRequest(tx, order, now);
    await tx.insert(orderEvents).values({ orderId: order.id, fromStatus: order.status, toStatus: to, actor, actorUserId, reason: reason?.slice(0, 200) ?? null });
    const event = this.eventOf(order, to, actor, reason, now);
    // SEC-235: o cliente é avisado da falta (e de que ficou bloqueado nesta loja) e pode pedir revisão (LGPD art. 20).
    if (opts.noShow && order.settlement === 'direct') {
      event.absence = { reason: opts.noShow, blockedInStore: (await this.noShowCount(order.userId, tx, order.storeId)) >= (await this.params.getNumber('nao_comparecimento_bloqueio')) };
      if (opts.noShow === 'nobody_home') await this.alertStoreAbsences(tx, order.storeId);
    }
    return { event, refund };
  }

  /** SEC-235: loja que marca "cliente ausente" demais (mais de 3 em 7 dias) vai para a caixa de alertas do admin. */
  private async alertStoreAbsences(tx: Tx, storeId: string): Promise<void> {
    const [row] = await tx.select({ n: count() }).from(orders).where(and(eq(orders.storeId, storeId), eq(orders.noShowReason, 'nobody_home'), sql`${orders.noShowAt} > now() - interval '7 days'`));
    if ((row?.n ?? 0) > STORE_ABSENCES_ALERT_AFTER) await this.payments.raiseAlertIn(tx, 'store_no_show_rate', { storeId });
  }

  /** SEC-235 / LGPD art. 20: o cliente pede a revisão da falta. Repetir não duplica; o admin decide (desfazer pelo desbloqueio ou manter). */
  async requestNoShowReview(userId: string, orderId: string, message: string | null): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, userId))).for('update');
      if (!order) throw errors.notFound('Pedido não encontrado.');
      if (!order.noShowAt || order.noShowWaivedAt) throw errors.conflict('NO_SHOW_NOT_FOUND', 'Não há falta para revisar', 'Este pedido não tem registro de falta em aberto.');
      if (order.noShowReviewRequestedAt) return;
      await tx.update(orders).set({ noShowReviewRequestedAt: new Date(), noShowReviewNote: message }).where(eq(orders.id, order.id));
      // O texto do cliente fica no pedido (apagado na exclusão da conta); o alerta leva só o identificador.
      await this.payments.raiseAlertIn(tx, 'no_show_review_requested', { orderId: order.id, orderNumber: order.number, storeId: order.storeId });
    });
  }

  private eventOf(order: OrderRow, to: OrderStatus, actor: OrderActor, reason: string | null, at: Date): OrderEvent {
    return { orderId: order.id, number: order.number, userId: order.userId, storeId: order.storeId, from: order.status, to, actor, reason, at, ...(order.settlement === 'direct' ? { direct: true } : {}) };
  }

  /** Entrega da loja não tem corrida para encerrar o pedido de cancelamento por atraso: ele perde o objeto quando o pedido sai de "a caminho". */
  private async supersedeLateRequest(tx: Tx, order: OrderRow, now: Date): Promise<void> {
    if (order.deliveryBy !== 'store' || order.status !== 'out_for_delivery') return;
    await tx
      .update(orderCancelRequests)
      .set({ status: 'superseded', decidedAt: now, decidedBy: 'system', decisionNote: 'Encerrado: o pedido já mudou de estado antes da resposta' })
      .where(and(eq(orderCancelRequests.orderId, order.id), eq(orderCancelRequests.kind, 'late'), eq(orderCancelRequests.status, 'pending')));
  }

  /** Conclui o estorno agendado (fora da transação). Se o provedor recusar, o pagamentos registra backoff e alerta (SEC-130) e a conciliação refaz. */
  async finishRefund(refund: PendingRefund | null): Promise<void> {
    if (!refund) return;
    try {
      await this.payments.executeScheduledRefund(refund.attemptId, refund.amountCents, refund.reason, refund.key);
    } catch (error) {
      this.logger.warn(`estorno do pedido (tentativa ${refund.attemptId}) pendente: ${safeErrorMessage(error)}`);
    }
  }

  /** Cancelamento pelo cliente (RN-08): livre até o aceite; depois, 409 `ORDER_NOT_CANCELLABLE`. Idempotente. */
  /**
   * BUG-015 / WB-028 C2: com o pedido EM SEPARAÇÃO o cliente não cancela; ele PEDE o cancelamento e a loja decide em
   * `cancelamento_resposta_min`. Idempotente (toque duplo devolve a mesma solicitação). Outro estado: 409 com a orientação.
   */
  async requestCancel(userId: string, orderId: string, reason: string | null): Promise<CancelRequestView> {
    const timeoutMin = await this.params.getNumber('cancelamento_resposta_min');
    let order: OrderRow | undefined;
    const row = await this.db.transaction(async (tx) => {
      [order] = await tx.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, userId))).for('update');
      if (!order) throw errors.notFound('Pedido não encontrado.');
      if (order.status !== 'in_preparation') {
        throw errors.conflict('ORDER_NOT_CANCELLABLE', 'Não dá para pedir o cancelamento agora', order.status === 'received' || order.status === 'accepted' ? 'Neste momento você pode cancelar direto.' : 'Fale com a loja.');
      }
      const [open] = await tx.select().from(orderCancelRequests).where(and(eq(orderCancelRequests.orderId, orderId), eq(orderCancelRequests.kind, 'preparation'), eq(orderCancelRequests.status, 'pending')));
      if (open) return open;
      const [created] = await tx.insert(orderCancelRequests).values({ orderId, reason: reason?.slice(0, 200) ?? null }).returning();
      return created!;
    });
    if (order) await this.bus.emit(this.eventOf(order, order.status, 'customer', 'Cliente pediu o cancelamento', new Date())).catch(() => undefined);
    return presentCancelRequest(row, timeoutMin);
  }

  /** A solicitação mais recente do pedido (qualquer estado), para as telas. */
  async cancelRequestOf(orderId: string): Promise<CancelRequestView | null> {
    const [row] = await this.db.select().from(orderCancelRequests).where(and(eq(orderCancelRequests.orderId, orderId), eq(orderCancelRequests.kind, 'preparation'))).orderBy(desc(orderCancelRequests.requestedAt)).limit(1);
    return row ? presentCancelRequest(row, await this.params.getNumber('cancelamento_resposta_min')) : null;
  }

  /** WB-253 C3: a solicitação de cancelamento por atraso mais recente (pedido em saída para entrega); nula se nunca houve. */
  async lateCancelRequestOf(orderId: string): Promise<CancelRequestView | null> {
    const [row] = await this.db.select().from(orderCancelRequests).where(and(eq(orderCancelRequests.orderId, orderId), eq(orderCancelRequests.kind, 'late'))).orderBy(desc(orderCancelRequests.requestedAt)).limit(1);
    return row ? presentCancelRequest(row, await this.params.getNumber('entrega_cancel_resposta_min')) : null;
  }

  async cancelByCustomer(userId: string, orderId: string, reason: string | null): Promise<void> {
    let done: { event: OrderEvent; refund: PendingRefund | null } | null = null;
    await this.db.transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, userId))).for('update');
      if (!order) throw errors.notFound('Pedido não encontrado.');
      if (order.status === 'cancelled' && order.cancelledBy === 'customer') return;
      if (!canTransition(order.status, 'cancelled', 'customer', order.mode, order.deliveryBy)) {
        throw errors.conflict('ORDER_NOT_CANCELLABLE', 'O pedido não pode mais ser cancelado', 'Peça o cancelamento à loja ou fale com o suporte.');
      }
      done = await this.closeOrder(tx, order, 'cancelled', 'customer', reason, userId);
    });
    if (!done) return;
    const result = done as { event: OrderEvent; refund: PendingRefund | null };
    await this.finishRefund(result.refund);
    await this.bus.emit(result.event);
  }

  /**
   * Transição que não encerra o pedido (aceite, separação, saída, entrega). Valida ator e modo, grava horário e evento.
   * Repetir o mesmo destino é idempotente (toque duplo, retry de rede): devolve `null` e nada muda.
   */
  async advance(tx: Tx, order: OrderRow, to: OrderStatus, actor: OrderActor, actorUserId: string | null, reason: string | null = null, deliveredAt?: Date): Promise<OrderEvent | null> {
    if (order.status === to) return null;
    if (!canTransition(order.status, to, actor, order.mode, order.deliveryBy)) {
      throw errors.conflict('INVALID_TRANSITION', 'Transição não permitida', `O pedido está em "${order.status}" e não pode ir para "${to}".`, { currentStatus: order.status });
    }
    const now = new Date();
    await tx
      .update(orders)
      .set({ status: to, updatedAt: now, ...(to === 'accepted' ? { acceptedAt: now, acceptDeadlineAt: null } : {}), ...(to === 'delivered' ? { deliveredAt: deliveredAt ?? now } : {}) })
      .where(eq(orders.id, order.id));
    await tx.insert(orderEvents).values({ orderId: order.id, fromStatus: order.status, toStatus: to, actor, actorUserId, reason: reason?.slice(0, 200) ?? null });
    await this.supersedeLateRequest(tx, order, now);
    if (to === 'out_for_delivery' && order.deliveryBy === 'store') await this.refreshEtaOnDispatch(tx, order);
    // A-02: o pedido de cancelamento "em separação" só vale enquanto o pedido está em separação; ao sair, deixa de ficar pendente (a loja não responde mais a ele).
    if (order.status === 'in_preparation') {
      await tx
        .update(orderCancelRequests)
        .set({ status: 'superseded', decidedAt: now, decidedBy: 'system', decisionNote: 'Encerrado: o pedido saiu de separação antes da resposta' })
        .where(and(eq(orderCancelRequests.orderId, order.id), eq(orderCancelRequests.kind, 'preparation'), eq(orderCancelRequests.status, 'pending')));
    }
    return this.eventOf(order, to, actor, reason, now);
  }

  // =================================================================== pagamento (ganchos)

  /** Roda na transação do pagamento: aprovado paga o pedido; recusado/expirado devolve o estoque. */
  async onAttemptTransition(tx: Tx, attempt: PaymentAttempt, _from: PaymentStatus, remote: ProviderPayment | null): Promise<void> {
    if (!UUID_RE.test(attempt.externalReference)) return;
    const [order] = await tx.select().from(orders).where(eq(orders.id, attempt.externalReference)).for('update');
    if (!order) return; // pagamento avulso (ferramentas de dev)
    // SEC-134: a tentativa precisa ser a do pedido (vínculo, valor e loja); senão não paga, alerta e (se aprovada) estorna.
    if ((order.paymentAttemptId && order.paymentAttemptId !== attempt.id) || attempt.amountCents !== order.totalCents || attempt.storeId !== order.storeId) {
      this.rejectedAttempts.add(attempt.id);
      capOldest(this.rejectedAttempts);
      return;
    }
    if (!order.paymentAttemptId) await tx.update(orders).set({ paymentAttemptId: attempt.id }).where(eq(orders.id, order.id));
    if (order.status !== 'awaiting_payment') return; // pedido já encerrado: o `afterTransition` estorna se foi pago

    const events: OrderEvent[] = [];
    if (attempt.status === 'approved') {
      events.push(await this.markPaid(tx, order, attempt, remote));
    } else if (attempt.status === 'declined' || attempt.status === 'expired' || attempt.status === 'cancelled') {
      events.push((await this.closeOrder(tx, order, 'expired', 'system', attempt.status === 'declined' ? 'Pagamento recusado' : 'Pagamento não realizado a tempo', null)).event);
    }
    if (events.length > 0) {
      this.pendingEvents.set(attempt.id, events);
      capOldest(this.pendingEvents);
    }
  }

  /**
   * O pedido chega à loja (`received`): o estoque reservado vira baixa, começa o prazo de aceite e a faixa de chegada se reancora. É o que o
   * pagamento aprovado faz e, no modo direto, o que a própria criação faz. Devolve o instante gravado em `paidAt`.
   */
  private async confirmReceived(tx: Tx, order: OrderRow): Promise<Date> {
    const items = await tx.select().from(orderItems).where(and(eq(orderItems.orderId, order.id), eq(orderItems.stockState, 'reserved')));
    await this.inventory.commitSale(tx, items.map((i) => ({ variantId: i.variantId, quantity: i.quantity })));
    await tx.update(orderItems).set({ stockState: 'sold' }).where(and(eq(orderItems.orderId, order.id), eq(orderItems.stockState, 'reserved')));
    await this.reservations.confirm(tx, order.id); // B1: confirmação da reserva DEPOIS de `commitSale` (estoque, depois campanha)
    const timeout = await this.params.getNumber('loja_aceite_timeout_min');
    const now = new Date();
    await tx
      .update(orders)
      .set({
        status: 'received',
        stockState: 'sold',
        paidAt: now,
        acceptDeadlineAt: new Date(now.getTime() + timeout * 60_000),
        // DEC-053: a espera do PIX não é culpa da loja nem da logística; a faixa de chegada conta a partir do pagamento.
        ...(order.etaToAt ? { etaFromAt: new Date(now.getTime() + order.etaMinMinutes * 60_000), etaToAt: new Date(now.getTime() + order.etaMaxMinutes * 60_000) } : {}),
        updatedAt: now,
      })
      .where(eq(orders.id, order.id));
    return now;
  }

  private async markPaid(tx: Tx, order: OrderRow, attempt: PaymentAttempt, remote: ProviderPayment | null): Promise<OrderEvent> {
    const now = await this.confirmReceived(tx, order);
    // Comissão congelada no pagamento (RN-10): o `finance` do pedido é a base do lançamento.
    await this.ledger.recordSale(tx, { orderId: order.id, storeId: order.storeId, attemptId: attempt.id, finance: order.finance as unknown as OrderFinance });
    if (remote?.providerFeeCents !== undefined && remote.providerFeeCents > 0) await this.ledger.recordProviderFee(tx, { orderId: order.id, storeId: order.storeId, attemptId: attempt.id, feeCents: remote.providerFeeCents });
    await tx.insert(orderEvents).values({ orderId: order.id, fromStatus: 'awaiting_payment', toStatus: 'received', actor: 'system', reason: 'Pagamento aprovado' });
    return this.eventOf(order, 'received', 'system', 'Pagamento aprovado', now);
  }

  /** Depois do commit: publica o evento e estorna pagamento que chegou para pedido já encerrado (SEC-040). */
  async afterTransition(attempt: PaymentAttempt): Promise<void> {
    const events = this.pendingEvents.get(attempt.id) ?? [];
    this.pendingEvents.delete(attempt.id);
    for (const event of events) await this.bus.emit(event);
    if (this.rejectedAttempts.delete(attempt.id)) {
      await this.payments.raiseAlert(attempt.id, 'order_attempt_mismatch', { orderId: attempt.externalReference });
      if (attempt.status === 'approved') await this.payments.refundBySystem(attempt.id, attempt.amountCents, 'order_attempt_mismatch', `auto-refund-mismatch:${attempt.id}`);
      return;
    }
    if (attempt.status !== 'approved' || !UUID_RE.test(attempt.externalReference)) return;
    const [order] = await this.db.select().from(orders).where(eq(orders.id, attempt.externalReference));
    if (order && (order.status === 'cancelled' || order.status === 'expired' || order.status === 'refused')) {
      await this.payments.refundBySystem(attempt.id, attempt.amountCents, 'order_closed', `auto-refund-closed:${attempt.id}`);
    }
  }

  /**
   * I2: o provedor contestou o pagamento aprovado. Na transação do pagamento: marca o pedido (`disputedAt`), lança o chargeback no
   * ledger (a loja passa a dever a parte dela) e audita. O alerta `payment_disputed` é do pagamento. Idempotente.
   */
  async onDisputed(tx: Tx, attempt: PaymentAttempt): Promise<void> {
    if (!UUID_RE.test(attempt.externalReference)) return;
    const [order] = await tx.select().from(orders).where(eq(orders.id, attempt.externalReference)).for('update');
    if (!order || order.paymentAttemptId !== attempt.id) return;
    if (order.disputedAt === null) {
      await tx.update(orders).set({ disputedAt: new Date(), updatedAt: new Date() }).where(eq(orders.id, order.id));
      await this.audit.record(tx, { ip: null, userAgent: null, requestId: null, deviceId: null, principal: null }, { action: 'order.disputed', targetType: 'order', targetId: order.id, actorId: null, actorRole: 'system', after: { attemptId: attempt.id, amountCents: attempt.amountCents } });
    }
    await this.ledger.recordChargeback(tx, { orderId: order.id, reason: 'chargeback' });
    await this.syncReservationRefund(tx, order.id);
  }

  /** I3: a tarifa do provedor só apareceu depois da aprovação: lança uma vez (`fee:<pedido>`). */
  async onFeeKnown(tx: Tx, attempt: PaymentAttempt, remote: ProviderPayment): Promise<void> {
    if (!UUID_RE.test(attempt.externalReference) || (remote.providerFeeCents ?? 0) <= 0) return;
    const [order] = await tx.select({ id: orders.id, storeId: orders.storeId, paymentAttemptId: orders.paymentAttemptId }).from(orders).where(eq(orders.id, attempt.externalReference));
    if (!order || order.paymentAttemptId !== attempt.id || !(await this.ledger.hasSale(order.id, tx))) return;
    await this.ledger.recordProviderFee(tx, { orderId: order.id, storeId: order.storeId, attemptId: attempt.id, feeCents: remote.providerFeeCents! });
  }

  /** Estorno confirmado pelo provedor: lança no ledger com a mesma chave (idempotente). */
  async onRefundConfirmed(tx: Tx, attempt: PaymentAttempt, refund: { amountCents: number; idempotencyKey: string; reason: string }): Promise<void> {
    if (!UUID_RE.test(attempt.externalReference)) return;
    if (!(await this.ledger.hasSale(attempt.externalReference, tx))) return; // estorno de PIX tardio: nunca houve venda lançada
    await this.ledger.recordRefund(tx, { orderId: attempt.externalReference, refundCents: refund.amountCents, refundKey: refund.idempotencyKey, reason: refund.reason });
    await this.syncReservationRefund(tx, attempt.externalReference);
  }

  /** R10: o estorno cumulativo do razão (mesma fórmula arredondada do `refundLines`) é o que a reserva da campanha devolve; o primeiro estorno total só libera a primeira compra de pedido NÃO entregue (Q17). */
  private async syncReservationRefund(tx: Tx, orderId: string): Promise<void> {
    const [order] = await tx.select({ totalCents: orders.totalCents, deliveredAt: orders.deliveredAt }).from(orders).where(eq(orders.id, orderId));
    if (!order) return;
    await this.reservations.syncRefund(tx, orderId, { afterRefundedCents: await this.ledger.refundedCents(tx, orderId), totalCents: order.totalCents, delivered: order.deliveredAt !== null });
  }

  /**
   * SEC-039: estorno manual do admin, total ou parcial, sobre o pagamento do pedido. Acima de `estorno_super_admin_cents` só
   * o super admin; motivo obrigatório; chave de idempotência do cliente HTTP (repetir não estorna de novo). A auditoria nasce
   * na transação que confirma o estorno (SEC-074). Se o provedor recusar, o estorno fica na fila de pendências (SEC-130)
   * e a resposta é `queued`.
   */
  async adminRefund(orderId: string, input: { amountCents: number; reason: string; idempotencyKey: string }, ctx: RequestContext): Promise<{ status: 'done' | 'queued'; refundedCents: number; remainingCents: number }> {
    const [order] = await this.db.select().from(orders).where(eq(orders.id, orderId));
    if (!order) throw errors.notFound('Pedido não encontrado.');
    if (!order.paymentAttemptId || !order.paidAt) throw errors.conflict('ORDER_NOT_PAID', 'Pedido sem pagamento a estornar');
    if (order.disputedAt) throw errors.conflict('ORDER_DISPUTED', 'Pedido com pagamento contestado', 'O provedor já debitou o valor (chargeback); não há o que estornar.');
    const limit = await this.params.getNumber('estorno_super_admin_cents');
    const isSuper = ctx.principal?.adminProfile === 'super_admin';
    if (input.amountCents > limit && !isSuper) {
      throw new AppError(403, 'SUPER_ADMIN_REQUIRED', 'Estorno acima do limite do seu perfil', { detail: 'Valores acima do limite exigem o super admin.' });
    }
    // SEC-142: o limite vale pela soma (por pedido e por operador no dia), conferida sob lock ao gravar a intenção.
    const cap = isSuper ? undefined : { perOrderCents: limit, perActorDayCents: await this.params.getNumber('estorno_financeiro_dia_cents') };
    const key = `${ADMIN_REFUND_KEY_PREFIX}${input.idempotencyKey}`;
    let status: 'done' | 'queued' = 'done';
    try {
      await this.payments.refund(order.paymentAttemptId, input.amountCents, input.reason, key, ctx, cap);
    } catch (error) {
      const queued = await this.payments.hasQueuedRefund(order.paymentAttemptId, key);
      if (!queued) throw error;
      status = 'queued';
    }
    const attempt = await this.payments.getAttempt(order.paymentAttemptId);
    const pending = await this.payments.refundedOrPendingCents(this.db, attempt.id);
    // BUG-011: estorno que zera o pedido o encerra (a loja não aceita nem a logística despacha pedido já devolvido).
    if (pending >= attempt.amountCents) await this.cancelAfterFullRefund(orderId, input.reason, ctx);
    return { status, refundedCents: pending, remainingCents: attempt.amountCents - pending };
  }

  /** Estorno total manual leva o pedido ativo a CANCELADO (ator admin): estoque devolvido, corrida cancelada e auditoria. Pedido já encerrado ou entregue fica como está. */
  private async cancelAfterFullRefund(orderId: string, reason: string, ctx: RequestContext): Promise<void> {
    let done: { event: OrderEvent } | null = null;
    await this.db.transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
      if (!order || !canTransition(order.status, 'cancelled', 'admin', order.mode, order.deliveryBy)) return;
      done = await this.closeOrder(tx, order, 'cancelled', 'admin', `Estorno total: ${reason}`, ctx.principal?.userId ?? null, { refund: false, ctx });
      await this.audit.record(tx, ctx, { action: 'order.cancel_by_full_refund', targetType: 'order', targetId: order.id, before: { status: order.status }, after: { status: 'cancelled' }, reason });
    });
    if (done) await this.bus.emit((done as { event: OrderEvent }).event);
  }

  /**
   * BUG-011 / RN-08: o admin cancela o pedido em qualquer estado ativo, com motivo (auditado) e, por padrão, estorno do que
   * falta devolver. Sem super admin, o estorno do cancelamento conta no limite acumulado (SEC-142). Repetir é idempotente.
   */
  async adminCancel(orderId: string, input: { reason: string; refund: boolean }, ctx: RequestContext): Promise<{ status: 'cancelled'; refundedCents: number; remainingCents: number }> {
    let done: { event: OrderEvent; refund: PendingRefund | null } | null = null;
    let attemptId: string | null = null;
    await this.db.transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
      if (!order) throw errors.notFound('Pedido não encontrado.');
      attemptId = order.paymentAttemptId;
      if (order.status === 'cancelled' && order.cancelledBy === 'admin') return; // repetição
      if (!canTransition(order.status, 'cancelled', 'admin', order.mode, order.deliveryBy)) {
        throw errors.conflict('ORDER_NOT_CANCELLABLE', 'O pedido não pode ser cancelado', `O pedido está em "${order.status}".`, { currentStatus: order.status });
      }
      const isSuper = ctx.principal?.adminProfile === 'super_admin';
      const limit = await this.params.getNumber('estorno_super_admin_cents');
      const manualCap: ManualRefundCap | undefined = isSuper ? undefined : { perOrderCents: limit, perActorDayCents: await this.params.getNumber('estorno_financeiro_dia_cents') };
      done = await this.closeOrder(tx, order, 'cancelled', 'admin', input.reason, ctx.principal?.userId ?? null, {
        refund: input.refund,
        ...(manualCap ? { manualCap } : {}),
        refundKey: `${ADMIN_REFUND_KEY_PREFIX}cancel:${order.id}`,
        ctx,
      });
      await this.audit.record(tx, ctx, { action: 'order.admin_cancel', targetType: 'order', targetId: order.id, before: { status: order.status }, after: { status: 'cancelled', refund: input.refund }, reason: input.reason });
    });
    const result = done as { event: OrderEvent; refund: PendingRefund | null } | null;
    if (result) {
      await this.finishRefund(result.refund);
      await this.bus.emit(result.event);
    }
    if (!attemptId) return { status: 'cancelled', refundedCents: 0, remainingCents: 0 };
    const attempt = await this.payments.getAttempt(attemptId);
    const pending = await this.payments.refundedOrPendingCents(this.db, attempt.id);
    return { status: 'cancelled', refundedCents: pending, remainingCents: attempt.amountCents - pending };
  }

  // =================================================================== logística (L.4)

  /**
   * A loja marca "pronto para coleta" (DEC-036): o pedido vai a `ready_for_collection` e nasce a corrida na MESMA transação
   * (idempotente: toque duplo não cria duas). O admin é avisado depois do commit (`afterReadyForCollection`).
   */
  async readyForCollection(tx: Tx, order: OrderRow, actorUserId: string, input: { volumes?: number | undefined; note?: string | undefined }): Promise<OrderEvent | null> {
    if (order.mode !== 'delivery') throw errors.conflict('INVALID_TRANSITION', 'Transição não permitida', 'Pedido de retirada não vai para a coleta da Webag.');
    const event = await this.advance(tx, order, 'ready_for_collection', 'store', actorUserId);
    const [store] = await tx.select().from(stores).where(eq(stores.id, order.storeId));
    const [customer] = await tx.select({ name: users.name, phone: users.phone }).from(users).where(eq(users.id, order.userId));
    const address = (order.address ?? {}) as { street?: string; number?: string; complement?: string | null; neighborhood?: string; city?: string; cityId?: string | null; neighborhoodId?: string | null };
    const snapshot = (order.deliverySnapshot ?? {}) as { expectedCostCents?: number };
    await this.deliveries.createInTx(
      tx,
      {
        orderId: order.id,
        storeId: order.storeId,
        volumes: input.volumes ?? 1,
        note: input.note ?? null,
        cityId: address.cityId ?? null,
        neighborhoodId: address.neighborhoodId ?? null,
        feeCents: order.deliveryFeeCents,
        expectedCostCents: snapshot.expectedCostCents ?? 0,
        etaToAt: order.etaToAt,
        actor: { id: actorUserId, role: 'store' },
        contact: {
          number: order.number,
          kind: 'delivery',
          storeName: store?.name ?? '',
          storePhone: store?.whatsapp ?? store?.phone ?? null,
          pickupAddress: storeAddressLine(store ?? {}),
          dropoffAddress: [address.street, address.number, address.complement, address.neighborhood, address.city].filter(Boolean).join(', '),
          customerFirstName: (customer?.name ?? '').trim().split(/\s+/)[0] ?? '',
          customerPhone: customer?.phone ?? null,
          volumes: input.volumes ?? 1,
          note: input.note ?? null,
          ...(order.settlement === 'direct' ? { direct: true } : {}),
        },
      },
      { ip: null, userAgent: null, requestId: null, deviceId: null, principal: null },
    );
    return event;
  }

  /** Depois do commit: o admin vê o pedido pronto no painel (alerta durável; o tempo real entra com o Socket.IO). */
  async afterReadyForCollection(order: OrderRow): Promise<void> {
    await this.payments.raiseAlert(null, 'delivery_ready', { orderId: order.id, orderNumber: order.number, storeId: order.storeId }).catch(() => undefined);
  }

  private readonly closingOrders = new Set<string>();
  private readonly pendingDeliveryEvents = new Map<string, { events: OrderEvent[]; refund: PendingRefund | null }>();

  /**
   * DEC-053 / A-06 (DEC-076): com o motoboy a caminho, só falta o deslocamento. A faixa NOVA é só informativa (colunas `eta_dispatch_*`, o que a tela
   * mostra) e só se ficar mais cedo que a prometida. A PROMESSA (`etaFromAt`/`etaToAt`, a faixa que o cliente aceitou) não muda: atraso,
   * cancelamento sem custo e compensação medem por ela.
   */
  private async refreshEtaOnDispatch(tx: Tx, order: OrderRow): Promise<void> {
    const snapshotEta = (order.deliverySnapshot as { eta?: { travelMin?: number } | null } | null)?.eta;
    if (!order.etaToAt || typeof snapshotEta?.travelMin !== 'number') return;
    const band = await this.params.getNumber('entrega_faixa_min');
    const now = Date.now();
    const toAt = new Date(now + (snapshotEta.travelMin + band) * 60_000);
    if (toAt.getTime() >= order.etaToAt.getTime()) return;
    const fromAt = new Date(now + Math.max(5, snapshotEta.travelMin - band) * 60_000);
    await tx.update(orders).set({ etaDispatchFromAt: fromAt, etaDispatchToAt: toAt }).where(eq(orders.id, order.id));
  }

  /**
   * A logística mudou a corrida (mesma transação): a entrega Webag leva o pedido junto. Coletou -> SAIU; entregou -> ENTREGUE;
   * devolvida à loja -> CANCELADO com estorno total. As demais mudanças (atribuir, confirmar, não entregue) não mudam o
   * estado do pedido; o cliente é avisado em `afterDeliveryChange`.
   */
  async onDeliveryChange(tx: Tx, delivery: Delivery, _from: DeliveryStatus | null, to: DeliveryStatus, actor: DeliveryActor, reason: string | null): Promise<void> {
    if (delivery.kind !== 'delivery') return; // coleta e reentrega de troca mudam a troca, não o pedido
    const [order] = await tx.select().from(orders).where(eq(orders.id, delivery.orderId)).for('update');
    if (!order) return;
    const who: OrderActor = actor.role === 'system' ? 'system' : 'admin';
    const events: OrderEvent[] = [];
    let refund: PendingRefund | null = null;
    if (to === 'cancelled' && order.mode === 'delivery' && order.status === 'ready_for_collection' && !this.closingOrders.has(order.id)) {
      // BUG-012 / WB-233 C6 / RN-18: a operação cancelou a corrida antes da coleta (loja desistiu, sem motoboy): o pedido pago não pode
      // ficar "pronto para coleta" sem corrida e sem desfecho. Vai a CANCELADO (ator admin), estoque devolvido e estorno total.
      const closed = await this.closeOrder(tx, order, 'cancelled', 'admin', reason ? `Entrega cancelada pela operação: ${reason}` : 'Entrega cancelada pela operação', actor.id);
      events.push(closed.event);
      refund = closed.refund;
    } else if (to === 'out_for_delivery' && order.status === 'ready_for_collection') {
      const event = await this.advance(tx, order, 'out_for_delivery', who, actor.id, 'Motoboy coletou o pedido');
      if (event) events.push(event);
      await this.refreshEtaOnDispatch(tx, order);
    } else if (to === 'delivered' && order.status === 'out_for_delivery') {
      // WB-262: a hora real informada pela operação (ou a do clique) vira a `deliveredAt` do pedido: janelas de troca e de avaliação contam dela.
      const event = await this.advance(tx, order, 'delivered', who, actor.id, 'Entrega concluída', delivery.deliveredAt ?? undefined);
      if (event) events.push(event);
    }
    // SEC-143: "devolvida à loja" é declarada pela operação; cancelar e estornar só depois que a loja confirma o recebimento
    // (`confirmStoreReturnInTx`). Até lá o pedido segue ativo e o admin é alertado em `afterDeliveryChange`.
    this.pendingDeliveryEvents.set(delivery.id, { events, refund });
    capOldest(this.pendingDeliveryEvents);
    void reason;
  }

  async afterDeliveryChange(delivery: Delivery, _from: DeliveryStatus | null, to: DeliveryStatus, actor: DeliveryActor, reason: string | null): Promise<void> {
    if (delivery.kind !== 'delivery') return;
    const pending = this.pendingDeliveryEvents.get(delivery.id);
    this.pendingDeliveryEvents.delete(delivery.id);
    if (pending?.refund) await this.finishRefund(pending.refund);
    const [order] = await this.db.select().from(orders).where(eq(orders.id, delivery.orderId));
    if (!order) return;
    if (to === 'returned_to_store') await this.payments.raiseAlert(null, 'return_awaiting_store', { orderId: order.id, orderNumber: order.number, storeId: order.storeId, deliveryId: delivery.id }).catch(() => undefined);
    for (const event of pending?.events ?? []) await this.bus.emit(event);
    // Aviso ao cliente a CADA mudança da corrida (L.3): o pedido pode manter o mesmo estado (ex.: motoboy a caminho).
    await this.bus.emit({ ...this.eventOf(order, order.status, actor.role === 'system' ? 'system' : 'admin', reason, new Date()), from: order.status, delivery: { id: delivery.id, status: to } });
  }

  /**
   * SEC-143: a loja confirmou que recebeu a mercadoria devolvida (ou o admin registra por ela, com motivo): só agora o pedido é
   * cancelado e estornado por inteiro, com a taxa de entrega (DEC-039e). Na transação de quem chama; o estorno sai depois do commit.
   */
  async confirmStoreReturnInTx(tx: Tx, order: OrderRow, via: 'store' | 'admin', ctx: RequestContext, reason: string | null): Promise<{ event: OrderEvent; refund: PendingRefund | null }> {
    await this.deliveries.confirmStoreReturnInTx(tx, order.id, via, ctx, reason);
    if (!PAID_STATUSES.includes(order.status) || order.status === 'delivered') throw errors.conflict('RETURN_NOT_PENDING', 'Não há devolução aguardando confirmação', 'O pedido já foi encerrado.');
    return this.closeOrder(tx, order, 'cancelled', 'admin', 'Entrega não realizada: pedido devolvido à loja', ctx.principal?.userId ?? null);
  }

  /** O admin registra a confirmação da loja (com motivo e auditoria), quando a loja não confirma no painel. */
  async adminConfirmStoreReturn(orderId: string, reason: string, ctx: RequestContext): Promise<void> {
    let done: { event: OrderEvent; refund: PendingRefund | null } | null = null;
    await this.db.transaction(async (tx) => {
      const [order] = await tx.select().from(orders).where(eq(orders.id, orderId)).for('update');
      if (!order) throw errors.notFound('Pedido não encontrado.');
      done = await this.confirmStoreReturnInTx(tx, order, 'admin', ctx, reason);
    });
    const result = done as { event: OrderEvent; refund: PendingRefund | null } | null;
    if (!result) return;
    await this.finishRefund(result.refund);
    await this.bus.emit(result.event);
  }

  /** Alerta para o painel do admin/financeiro (ex.: tentativa de adivinhar o código de retirada). */
  async raiseAlert(kind: string, details: Record<string, unknown>): Promise<void> {
    await this.payments.raiseAlert(null, kind, details);
  }

  /** A Webag cobriu um estorno que o provedor não concluiu (DEC-020a): lança a cobertura e a dívida da loja no ledger. */
  async onRefundCovered(tx: Tx, attempt: PaymentAttempt, coverage: { amountCents: number; idempotencyKey: string; reason: string }): Promise<void> {
    if (!UUID_RE.test(attempt.externalReference)) return;
    if (!(await this.ledger.hasSale(attempt.externalReference, tx))) return;
    await this.ledger.recordCoverage(tx, { orderId: attempt.externalReference, coverageCents: coverage.amountCents, coverageKey: coverage.idempotencyKey, reason: coverage.reason });
    await this.syncReservationRefund(tx, attempt.externalReference);
  }

  // =================================================================== varreduras

  /** PIX vencido, tentativa órfã e timeout de aceite da loja (RN-07). Idempotente; roda a cada ~20 s. */
  async sweep(now = new Date()): Promise<{ expiredPix: number; orphans: number; acceptTimeouts: number; pickupExpired: number }> {
    const expiredPix = await this.payments.expireDue(now);
    const orphans = await this.expireOrphans(now);
    const acceptTimeouts = await this.timeoutAccept(now);
    const pickupExpired = await this.expirePickups(now);
    await this.concludeStoreDeliveries(now);
    await this.alertStaleCancelRequests(now);
    await this.remindAccept(now);
    await this.remindPickups(now);
    await this.alertStoreCancelRate(now);
    return { expiredPix, orphans, acceptTimeouts, pickupExpired };
  }

  /**
   * BUG-017 / HIP-008: pedido pago há `loja_aceite_lembrete_min` sem aceite recebe UM lembrete ao dono e à equipe da loja (push),
   * antes do cancelamento por `loja_aceite_timeout_min`. A reivindicação é atômica: repetir a varredura não repete o aviso.
   */
  private async remindAccept(now: Date): Promise<number> {
    const minutes = await this.params.getNumber('loja_aceite_lembrete_min');
    const due = await this.db
      .select()
      .from(orders)
      .where(and(eq(orders.status, 'received'), isNull(orders.acceptRemindedAt), lte(orders.paidAt, new Date(now.getTime() - minutes * 60_000))))
      .orderBy(asc(orders.paidAt))
      .limit(100);
    let n = 0;
    for (const order of due) {
      const [claimed] = await this.db.update(orders).set({ acceptRemindedAt: now }).where(and(eq(orders.id, order.id), eq(orders.status, 'received'), isNull(orders.acceptRemindedAt))).returning({ id: orders.id });
      if (!claimed) continue;
      n += 1;
      await this.bus.emit({ ...this.eventOf(order, order.status, 'system', null, now), notice: 'accept_reminder' });
    }
    return n;
  }

  private lastCancelRateCheck = 0;

  /**
   * BUG-017 / RN-08: loja com índice de cancelamento por culpa dela (cancelou, recusou ou deixou vencer o aceite) acima de
   * `cancelamento_loja_alerta_pct` nos últimos 30 dias gera alerta ao admin (sem penalidade automática na 1.0). Só com amostra mínima
   * de `MIN_ORDERS_FOR_CANCEL_ALERT` pedidos pagos, para uma loja com 2 pedidos não alertar por 1 cancelamento. Roda a cada 6 h.
   */
  async alertStoreCancelRate(now: Date, force = false): Promise<number> {
    if (!force && now.getTime() - this.lastCancelRateCheck < 6 * 3_600_000) return 0;
    this.lastCancelRateCheck = now.getTime();
    const threshold = await this.params.getNumber('cancelamento_loja_alerta_pct');
    const since = new Date(now.getTime() - 30 * 86_400_000);
    const res = await this.db.execute<{ store_id: string; total: number; by_store: number }>(sql`
      select o.store_id, count(*)::int as total,
             count(*) filter (where o.no_show_at is null and (o.status = 'refused' or (o.status = 'cancelled' and (o.cancelled_by = 'store' or (o.cancelled_by = 'system' and o.cancel_reason = ${STORE_TIMEOUT_REASON})))))::int as by_store
        from orders o
       where o.created_at >= ${since.toISOString()}::timestamptz and (o.paid_at is not null or o.status in ('refused'))
         and not (o.status = 'cancelled' and o.cancelled_by = 'customer')
       group by o.store_id
      having count(*) >= ${MIN_ORDERS_FOR_CANCEL_ALERT}
    `);
    let alerted = 0;
    for (const row of res.rows) {
      if ((row.by_store * 100) / row.total <= threshold) continue;
      await this.payments.raiseAlert(null, 'store_cancel_rate', { storeId: row.store_id });
      alerted += 1;
    }
    return alerted;
  }

  /**
   * BUG-014 / WB-026 C3 / RN-07: retirada não feita em `retirada_prazo_horas` (padrão 48 h, contadas de "pronto para retirada") é
   * cancelada pelo sistema com estorno total e estoque devolvido. Idempotente: o pedido encerrado sai da consulta.
   */
  /** BUG-015 / WB-028 C2: a loja não respondeu ao pedido de cancelamento no prazo: o admin é alertado (uma vez) e decide. */
  private async alertStaleCancelRequests(now: Date): Promise<void> {
    const cutoff = new Date(now.getTime() - (await this.params.getNumber('cancelamento_resposta_min')) * 60_000);
    const stale = await this.db
      .select({ id: orderCancelRequests.id, orderId: orderCancelRequests.orderId })
      .from(orderCancelRequests)
      .where(and(eq(orderCancelRequests.kind, 'preparation'), eq(orderCancelRequests.status, 'pending'), lte(orderCancelRequests.requestedAt, cutoff), isNull(orderCancelRequests.alertedAt)))
      .limit(50);
    for (const row of stale) {
      const [claimed] = await this.db.update(orderCancelRequests).set({ alertedAt: now }).where(and(eq(orderCancelRequests.id, row.id), isNull(orderCancelRequests.alertedAt))).returning({ id: orderCancelRequests.id });
      if (claimed) await this.payments.raiseAlert(null, 'cancel_request_unanswered', { orderId: row.orderId, requestId: row.id }).catch(() => undefined);
    }
  }

  /**
   * BUG-014: 24 h antes de a retirada vencer (`retirada_prazo_horas`, contadas de "pronto para retirar") o cliente recebe UM aviso com
   * o prazo final. Com prazo curto (<= 24 h) o aviso sai na metade do prazo. A reivindicação é atômica (sem aviso repetido).
   */
  async remindPickups(now: Date): Promise<number> {
    const hours = await this.params.getNumber('retirada_prazo_horas');
    const leadH = Math.min(24, hours / 2);
    const remindFrom = new Date(now.getTime() - (hours - leadH) * 3_600_000);
    const expiredBefore = new Date(now.getTime() - hours * 3_600_000);
    const readyAt = sql`(select max(e.at) from order_events e where e.order_id = ${orders.id} and e.to_status = 'ready_for_pickup')`;
    const due = await this.db
      .select({ order: orders, readyAt: sql<string>`${readyAt}` })
      .from(orders)
      .where(and(eq(orders.status, 'ready_for_pickup'), isNull(orders.pickupRemindedAt), sql`${readyAt} <= ${remindFrom.toISOString()}::timestamptz`, sql`${readyAt} > ${expiredBefore.toISOString()}::timestamptz`))
      .limit(100);
    let n = 0;
    for (const { order, readyAt: ready } of due) {
      const [claimed] = await this.db.update(orders).set({ pickupRemindedAt: now }).where(and(eq(orders.id, order.id), eq(orders.status, 'ready_for_pickup'), isNull(orders.pickupRemindedAt))).returning({ id: orders.id });
      if (!claimed) continue;
      n += 1;
      await this.bus.emit({ ...this.eventOf(order, order.status, 'system', null, now), notice: 'pickup_reminder', pickupUntil: new Date(new Date(ready).getTime() + hours * 3_600_000) });
    }
    return n;
  }

  private async expirePickups(now: Date): Promise<number> {
    const hours = await this.params.getNumber('retirada_prazo_horas');
    const cutoff = new Date(now.getTime() - hours * 3_600_000);
    const due = await this.db
      .select({ id: orders.id })
      .from(orders)
      .where(
        and(
          eq(orders.status, 'ready_for_pickup'),
          sql`(select max(e.at) from order_events e where e.order_id = ${orders.id} and e.to_status = 'ready_for_pickup') <= ${cutoff.toISOString()}::timestamptz`,
        ),
      )
      .limit(50);
    let n = 0;
    for (const { id } of due) {
      let done: { event: OrderEvent; refund: PendingRefund | null } | null = null;
      await this.db.transaction(async (tx) => {
        const [order] = await tx.select().from(orders).where(eq(orders.id, id)).for('update');
        if (!order || order.status !== 'ready_for_pickup') return;
        done = await this.closeOrder(tx, order, 'cancelled', 'system', `Retirada não realizada em ${hours} h`, null, { noShow: 'pickup_expired' });
      });
      if (!done) continue;
      const result = done as { event: OrderEvent; refund: PendingRefund | null };
      n++;
      await this.finishRefund(result.refund);
      await this.bus.emit(result.event);
    }
    return n;
  }

  /**
   * RN-18 para a entrega da própria loja (sem corrida): "a caminho" há `auto_conclusao_entrega_h` sem a loja concluir vira entregue pelo
   * sistema, salvo se o cliente avisou que não recebeu.
   */
  private async concludeStoreDeliveries(now: Date): Promise<number> {
    const cutoff = new Date(now.getTime() - (await this.params.getNumber('auto_conclusao_entrega_h')) * 3_600_000);
    const due = await this.db
      .select({ id: orders.id })
      .from(orders)
      .where(
        and(
          eq(orders.status, 'out_for_delivery'),
          eq(orders.deliveryBy, 'store'),
          isNull(orders.notReceivedAt),
          sql`(select max(e.at) from order_events e where e.order_id = ${orders.id} and e.to_status = 'out_for_delivery') <= ${cutoff.toISOString()}::timestamptz`,
        ),
      )
      .orderBy(asc(orders.updatedAt))
      .limit(50);
    let n = 0;
    for (const { id } of due) {
      let event: OrderEvent | null = null;
      await this.db.transaction(async (tx) => {
        const [order] = await tx.select().from(orders).where(eq(orders.id, id)).for('update');
        if (order?.status === 'out_for_delivery' && !order.notReceivedAt) event = await this.advance(tx, order, 'delivered', 'system', null, 'Conclusão automática');
      });
      if (!event) continue;
      n += 1;
      await this.bus.emit(event);
    }
    return n;
  }

  private async expireOrphans(now: Date): Promise<number> {
    const due = await this.db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.status, 'awaiting_payment'), lt(orders.paymentExpiresAt, new Date(now.getTime() - ORPHAN_GRACE_MS))))
      .orderBy(asc(orders.paymentExpiresAt))
      .limit(50);
    let n = 0;
    for (const { id } of due) {
      const events: OrderEvent[] = [];
      await this.db.transaction(async (tx) => {
        const [order] = await tx.select().from(orders).where(eq(orders.id, id)).for('update');
        if (!order || order.status !== 'awaiting_payment') return;
        const [attempt] = order.paymentAttemptId ? await tx.select().from(paymentAttempts).where(eq(paymentAttempts.id, order.paymentAttemptId)) : [];
        if (attempt && (attempt.status === 'approved' || attempt.status === 'pending_3ds')) return; // o webhook ou a conciliação resolve
        events.push((await this.closeOrder(tx, order, 'expired', 'system', 'Pagamento não realizado a tempo', null)).event);
        n++;
      });
      for (const event of events) await this.bus.emit(event);
    }
    return n;
  }

  private async timeoutAccept(now: Date): Promise<number> {
    const due = await this.db
      .select({ id: orders.id })
      .from(orders)
      .where(and(eq(orders.status, 'received'), lte(orders.acceptDeadlineAt, now)))
      .orderBy(asc(orders.acceptDeadlineAt))
      .limit(50);
    let n = 0;
    for (const { id } of due) {
      let done: { event: OrderEvent; refund: PendingRefund | null } | null = null;
      await this.db.transaction(async (tx) => {
        const [order] = await tx.select().from(orders).where(eq(orders.id, id)).for('update');
        if (!order || order.status !== 'received') return;
        done = await this.closeOrder(tx, order, 'cancelled', 'system', STORE_TIMEOUT_REASON, null);
      });
      if (!done) continue;
      const result = done as { event: OrderEvent; refund: PendingRefund | null };
      n++;
      await this.finishRefund(result.refund);
      await this.bus.emit(result.event);
    }
    return n;
  }

  // =================================================================== leitura (cliente)

  /** Pedido da conta (404 para o de outra conta, SEC-020). */
  async getForCustomer(userId: string, orderId: string) {
    const [order] = await this.db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, userId)));
    if (!order) throw errors.notFound('Pedido não encontrado.');
    return this.present(order);
  }

  async present(order: OrderRow) {
    const [items, events, [store], attempt] = await Promise.all([
      this.db.select().from(orderItems).where(eq(orderItems.orderId, order.id)).orderBy(asc(orderItems.createdAt), asc(orderItems.id)),
      this.db.select().from(orderEvents).where(eq(orderEvents.orderId, order.id)).orderBy(asc(orderEvents.id)),
      this.db.select({ id: stores.id, name: stores.name, whatsapp: stores.whatsapp, logoAssetId: stores.logoAssetId }).from(stores).where(eq(stores.id, order.storeId)),
      this.payments.latestForReference(order.id),
    ]);
    const [logo] = store?.logoAssetId ? await this.db.select().from(mediaAssets).where(eq(mediaAssets.id, store.logoAssetId)) : [];
    const cancelRequest = await this.cancelRequestOf(order.id);
    const delay = await this.delayOf(order);
    const paid = PAID_STATUSES.includes(order.status);
    const cancelled = order.status === 'cancelled' || order.status === 'refused';
    const finance = order.finance as unknown as OrderFinance;
    return {
      id: order.id,
      number: order.number,
      status: order.status,
      mode: order.mode,
      settlement: order.settlement,
      deliveryBy: order.deliveryBy,
      createdAt: order.createdAt.toISOString(),
      updatedAt: order.updatedAt.toISOString(),
      store: { id: order.storeId, name: store?.name ?? '', logo: { urls: (logo ? this.media.publicVariants(logo) : null) ?? {} }, whatsapp: store?.whatsapp ?? null },
      items: items.map((i) => ({ productId: i.productId, variantId: i.variantId, name: i.name, attributes: i.attributes, image: { urls: i.image }, quantity: i.quantity, unitPrice: money(i.unitPriceCents), lineTotal: money(i.lineTotalCents) })),
      summary: {
        subtotal: money(order.subtotalCents),
        delivery: money(order.deliveryFeeCents),
        deliveryEstimated: false,
        freeShipping: order.deliveryFeeCents === 0,
        serviceFee: money(order.serviceFeeCents),
        discount: money(order.discountCents),
        total: money(order.totalCents),
        minimumTotalApplied: false,
        platformDiscountCapped: finance.platformDiscountCapped === true,
        missingForMinimum: null,
      },
      couponCode: order.couponCode,
      delivery: order.mode === 'delivery' && order.address ? { address: order.address, etaMinMinutes: order.etaMinMinutes, etaMaxMinutes: order.etaMaxMinutes, eta: etaOfOrder(order) } : null,
      pickup: order.mode === 'pickup' && order.pickup ? { ...order.pickup, code: paid ? order.pickupCode : null } : null,
      payment: { method: order.paymentMethod, status: order.settlement === 'direct' ? ('not_applicable' as const) : publicPaymentStatus(attempt?.status) },
      exchangePolicy: { voluntaryDays: order.exchangeVoluntaryDays, collectionFeeCents: order.exchangeCollectionFeeCents, version: order.exchangePolicyVersion },
      timeline: events.map((e) => ({ status: e.toStatus, at: e.at.toISOString(), actor: e.actor, reason: e.reason })),
      allowedActions: (await this.allowedActionsOf(order)).filter((a) => a !== 'request_cancel' || cancelRequest?.status !== 'pending'),
      /** BUG-015: o pedido de cancelamento em separação e o que a loja respondeu; nulo se nunca houve. */
      cancelRequest,
      /** WB-253: atraso da entrega calculado no servidor (aviso, cancelamento sem custo e a resposta da operação); nulo fora da entrega ativa. */
      delay,
      /** F2: compensação por atraso concedida a este pedido (cupom pessoal da migração 0042); nulo se não houve. O cupom está também em `GET /v1/me/coupons`. */
      compensation: await this.compensationOf(order),
      /** WB-259 (F3): o estorno do pedido (valor, meio, andamento e o prazo em texto fixo por meio); nulo sem estorno. */
      refund: await this.refundOf(order),
      /** B.1: prazos finais da troca já na entrada do pedido ("Troca até 25/11"); nulos fora do prazo ou sem entrega. */
      exchange: this.exchangeWindowOf(order),
      cancellation: cancelled && order.cancelledAt && order.cancelledBy ? { by: order.cancelledBy, reason: order.cancelReason, at: order.cancelledAt.toISOString() } : null,
      /** SEC-235: falta registrada neste pedido (só no modo direto) e o pedido de revisão do cliente; nulo sem falta. */
      noShow: order.noShowAt
        ? { reason: order.noShowReason!, at: order.noShowAt.toISOString(), reviewRequestedAt: order.noShowReviewRequestedAt?.toISOString() ?? null, waivedAt: order.noShowWaivedAt?.toISOString() ?? null, canRequestReview: !order.noShowReviewRequestedAt && !order.noShowWaivedAt }
        : null,
      tracking: order.mode !== 'delivery' ? null : order.deliveryBy === 'store' ? storeTracking(order, events) : await this.trackingOf(order),
    };
  }

  /** WB-259 (F3): o estorno do pedido; o prazo é texto fixo por meio, sem data prometida (RN-08, DEC-065; `[HIPÓTESE; HIP-P09; J16]`). */
  private async refundOf(order: OrderRow) {
    const refund = await this.payments.refundSummaryForReference(order.id);
    if (!refund) return null;
    return { amountCents: refund.amountCents, method: refund.method, status: refund.status, deadlineText: REFUND_DEADLINE_TEXT[refund.method] };
  }

  /** F2: o cupom de compensação por atraso gerado por este pedido (`coupons.source_order_id`), só para o dono; entregue com atraso. */
  private async compensationOf(order: OrderRow) {
    if (order.mode !== 'delivery' || order.status !== 'delivered') return null;
    const [coupon] = await this.db
      .select({ code: coupons.code, kind: coupons.kind, value: coupons.value, endsAt: coupons.endsAt, active: coupons.active, used: sql<boolean>`exists (select 1 from ${couponRedemptions} r where r.coupon_id = ${coupons.id} and r.user_id = ${order.userId}::uuid and r.released_at is null)` })
      .from(coupons)
      .where(and(eq(coupons.sourceOrderId, order.id), eq(coupons.ownerUserId, order.userId)));
    if (!coupon || (coupon.kind !== 'free_shipping' && coupon.kind !== 'fixed')) return null;
    // Mesma regra de `GET /v1/me/coupons`.
    const status = coupon.used ? 'used' : coupon.endsAt.getTime() <= Date.now() || !coupon.active ? 'expired' : 'available';
    return { kind: coupon.kind, valueCents: coupon.kind === 'fixed' ? coupon.value : null, code: coupon.code, validUntil: coupon.endsAt.toISOString(), status };
  }

  private async delayOf(order: OrderRow) {
    if (order.mode !== 'delivery') return null;
    const state = lateStateOf(order, await this.params.getNumber('entrega_atraso_tolerancia_min'), new Date());
    if (state.cancelAvailableAt === null) return null;
    return { late: state.late, canCancelWithoutCost: state.canCancelWithoutCost, cancelAvailableAt: state.cancelAvailableAt.toISOString(), cancelMode: state.cancelMode, respondWithinMin: await this.params.getNumber('entrega_cancel_resposta_min'), cancelRequest: await this.lateCancelRequestOf(order.id) };
  }

  /** Ações do cliente agora: estado + prazos que contam da entrega (avaliar: `avaliacao_janela_dias`; troca: qualquer um dos 3 tipos ainda no prazo). */
  private async allowedActionsOf(order: OrderRow): Promise<CustomerAction[]> {
    const actions = this.actionsOf(order).filter((a) => !WINDOWED_ACTIONS.includes(a));
    if (order.status !== 'delivered' || !order.deliveredAt) return actions;
    const ratingDays = await this.params.getNumber('avaliacao_janela_dias');
    if (customerActions(order.status).includes('rate') && Date.now() <= order.deliveredAt.getTime() + ratingDays * DAY_MS) actions.push('rate');
    if (customerActions(order.status).includes('request_exchange') && this.exchangeWindowOf(order).canRequest) actions.push('request_exchange');
    return actions;
  }

  private actionsOf(order: OrderRow): CustomerAction[] {
    const actions = customerActions(order.status).filter((a) => IMPLEMENTED_ACTIONS.includes(a));
    const recentlyDelivered = order.status === 'delivered' && order.deliveredAt !== null && Date.now() - order.deliveredAt.getTime() <= NOT_RECEIVED_WINDOW_MS;
    return recentlyDelivered && !actions.includes('report_not_received') ? [...actions, 'report_not_received' as const] : actions;
  }

  /** Prazos finais (a mais longa de cada tipo): arrependimento (7 dias), troca voluntária da loja e defeito. Pedido não entregue: tudo nulo. */
  private exchangeWindowOf(order: OrderRow) {
    if (order.status !== 'delivered' || !order.deliveredAt) return { canRequest: false, withdrawalUntil: null, voluntaryUntil: null, defectUntil: null };
    const at = (days: number) => new Date(order.deliveredAt!.getTime() + days * DAY_MS);
    const withdrawal = at(windowDays({ type: 'withdrawal', productDurable: true, storeVoluntaryDays: order.exchangeVoluntaryDays }));
    const voluntary = order.exchangeVoluntaryDays > 0 ? at(order.exchangeVoluntaryDays) : null;
    const defect = at(windowDays({ type: 'defect', productDurable: true, storeVoluntaryDays: order.exchangeVoluntaryDays }));
    const now = Date.now();
    return { canRequest: [withdrawal, voluntary, defect].some((d) => d !== null && d.getTime() > now), withdrawalUntil: withdrawal.toISOString(), voluntaryUntil: voluntary?.toISOString() ?? null, defectUntil: defect.toISOString() };
  }

  /** Só para as rotas de simulação de desenvolvimento (F1): a tentativa de pagamento atual do pedido do cliente; 404 se não é dele. */
  async paymentAttemptIdOf(principal: Principal, orderId: string): Promise<string> {
    const [order] = await this.db.select({ paymentAttemptId: orders.paymentAttemptId }).from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, principal.userId)));
    if (!order) throw errors.notFound('Pedido não encontrado.');
    if (!order.paymentAttemptId) throw errors.conflict('ORDER_WITHOUT_PAYMENT', 'O pedido não tem pagamento a simular');
    return order.paymentAttemptId;
  }

  /**
   * B.1 "Não recebi meu pedido": avisa a operação (alerta `order_not_received`) e grava na auditoria; vale com o pedido a caminho ou
   * até 48 h depois de "entregue". Repetir é idempotente (um alerta por pedido). Não estorna nem muda o estado: a operação decide. Grava `not_received_at`, que impede a
   * auto-conclusão de 24 h da corrida (RN-07, BUG-020).
   */
  async reportNotReceived(principal: Principal, orderId: string, ctx: RequestContext): Promise<{ reported: true }> {
    const [order] = await this.db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, principal.userId)));
    if (!order) throw errors.notFound('Pedido não encontrado.');
    if (!this.actionsOf(order).includes('report_not_received')) throw errors.conflict('ORDER_NOT_REPORTABLE', 'Não dá para avisar agora', 'Só vale com o pedido a caminho ou até 48 h depois de entregue.');
    // BUG-020 (RN-07): o aviso trava a auto-conclusão de 24 h da corrida; a operação decide (guarda o primeiro aviso, repetir não muda).
    await this.db.update(orders).set({ notReceivedAt: sql`coalesce(${orders.notReceivedAt}, now())` }).where(eq(orders.id, order.id));
    await this.payments.raiseAlert(null, 'order_not_received', { orderId: order.id, orderNumber: order.number, storeId: order.storeId });
    await this.audit.recordStandalone(ctx, { action: 'order.not_received_reported', targetType: 'order', targetId: order.id, actorId: principal.userId, actorRole: 'customer' });
    return { reported: true };
  }

  /**
   * Acompanhamento da entrega Webag para o cliente (WB-235): estado da corrida, SÓ o primeiro nome do motoboy (sem telefone nem
   * foto) e o código de entrega a partir de "saiu para entrega". Nunca o contato do motoboy nem dado de outro cliente.
   */
  private async trackingOf(order: OrderRow) {
    const delivery = await this.deliveries.forOrder(order.id);
    if (!delivery) return null;
    const [courier] = delivery.courierId ? await this.db.select({ name: couriers.name }).from(couriers).where(eq(couriers.id, delivery.courierId)) : [];
    const events = await this.deliveries.events(delivery.id);
    const showCode = delivery.deliveryCode !== null && (delivery.status === 'out_for_delivery' || delivery.status === 'not_delivered');
    return {
      status: delivery.status,
      courierFirstName: courier ? (courier.name.trim().split(/\s+/)[0] ?? null) : null,
      attempts: delivery.attempts,
      failReason: delivery.status === 'not_delivered' ? delivery.failReason : null,
      deliveryCode: showCode ? delivery.deliveryCode : null,
      timeline: events.filter((e) => e.action !== 'whatsapp_sent' && !e.action.startsWith('cost')).map((e) => ({ status: e.toStatus, at: e.createdAt.toISOString() })),
    };
  }

  async paymentForCustomer(userId: string, orderId: string) {
    const [order] = await this.db.select().from(orders).where(and(eq(orders.id, orderId), eq(orders.userId, userId)));
    if (!order) throw errors.notFound('Pedido não encontrado.');
    const attempt = await this.payments.latestForReference(order.id);
    if (!attempt) throw errors.notFound('Pagamento não encontrado.');
    return {
      method: attempt.method,
      status: publicPaymentStatus(attempt.status),
      amount: money(attempt.amountCents),
      pix: attempt.method === 'pix' && attempt.pixCopyPaste && attempt.expiresAt && publicPaymentStatus(attempt.status) === 'pending' ? { copyPaste: attempt.pixCopyPaste, qrCodeBase64: attempt.pixQrBase64, expiresAt: attempt.expiresAt.toISOString() } : null,
      installments: attempt.installments,
      threeDsUrl: attempt.status === 'pending_3ds' ? attempt.threeDsUrl : null,
      declineReason: attempt.status === 'declined' ? declineText(attempt.declineReason) : null,
      updatedAt: attempt.updatedAt.toISOString(),
    };
  }

  async listForCustomer(userId: string, query: { scope?: 'active' | 'past' | undefined; cursor?: string | undefined; limit?: unknown }): Promise<Page<Awaited<ReturnType<OrdersService['summariesOf']>>[number]>> {
    const limit = parseLimit(query.limit);
    const cursor = decodeCursor<{ at: string; id: string }>(query.cursor);
    const active = [...ACTIVE_STATUSES];
    const rows = await this.db
      .select()
      .from(orders)
      .where(and(eq(orders.userId, userId), query.scope === 'active' ? inArray(orders.status, active) : query.scope === 'past' ? sql`${orders.status} not in (${sql.join(active.map((s) => sql`${s}`), sql`, `)})` : undefined, timestampCursorBefore(orders.createdAt, orders.id, cursor)))
      .orderBy(...timestampOrderDesc(orders.createdAt, orders.id))
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    const data = await this.summariesOf(page);
    const last = page.at(-1);
    return { data, nextCursor: rows.length > limit && last ? encodeCursor({ at: last.createdAt.toISOString(), id: last.id }) : null };
  }

  /** I9: 3 consultas por página (itens, lojas, logos) em vez de 3 por pedido; a ordem e o conteúdo são os mesmos de antes. */
  private async summariesOf(page: OrderRow[]) {
    if (page.length === 0) return [];
    const orderIds = page.map((o) => o.id);
    const storeIds = [...new Set(page.map((o) => o.storeId))];
    const [items, storeRows] = await Promise.all([
      this.db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds)).orderBy(asc(orderItems.createdAt), asc(orderItems.id)),
      this.db.select({ id: stores.id, name: stores.name, logoAssetId: stores.logoAssetId }).from(stores).where(inArray(stores.id, storeIds)),
    ]);
    const logoIds = [...new Set(storeRows.map((s) => s.logoAssetId).filter((id): id is string => id !== null))];
    const logos = logoIds.length > 0 ? await this.db.select().from(mediaAssets).where(inArray(mediaAssets.id, logoIds)) : [];
    const itemsByOrder = new Map<string, OrderItemRow[]>();
    for (const item of items) itemsByOrder.set(item.orderId, [...(itemsByOrder.get(item.orderId) ?? []), item]);
    const storeById = new Map(storeRows.map((s) => [s.id, s]));
    const logoById = new Map(logos.map((l) => [l.id, l]));
    return page.map((order) => {
      const orderItemRows = itemsByOrder.get(order.id) ?? [];
      const store = storeById.get(order.storeId);
      const logo = store?.logoAssetId ? logoById.get(store.logoAssetId) : undefined;
      return {
        id: order.id,
        number: order.number,
        status: order.status,
        mode: order.mode,
        settlement: order.settlement,
        deliveryBy: order.deliveryBy,
        store: { id: order.storeId, name: store?.name ?? '', logo: { urls: (logo ? this.media.publicVariants(logo) : null) ?? {} } },
        itemCount: orderItemRows.reduce((n, i) => n + i.quantity, 0),
        firstItemName: orderItemRows[0]?.name ?? '',
        firstItemImage: { urls: orderItemRows[0]?.image ?? {} },
        total: money(order.totalCents),
        createdAt: order.createdAt.toISOString(),
        // U8.5: a faixa "Chega entre 18:46 e 19:46" na linha do pedido; nula em retirada e em pedido sem faixa gravada (o app não inventa horário).
        eta: order.mode === 'delivery' ? etaOfOrder(order) : null,
      };
    });
  }
}

/** Estados internos (`creating`, `divergent`) aparecem como `pending` (contrato). */
export const publicPaymentStatus = (status: PaymentStatus | undefined): 'pending' | 'pending_3ds' | 'approved' | 'declined' | 'expired' | 'cancelled' | 'refunded' =>
  status === undefined || status === 'creating' || status === 'divergent' ? 'pending' : status;

/**
 * Acompanhamento da entrega feita pela própria loja (ADR-021): mesmo formato do da Webag (o app já mostra o código), sem motoboy. Só a partir
 * de "saiu para entrega"; o código aparece apenas enquanto está a caminho.
 */
function storeTracking(order: OrderRow, events: (typeof orderEvents.$inferSelect)[]) {
  if (order.status !== 'out_for_delivery' && order.status !== 'delivered') return null;
  return {
    status: order.status,
    courierFirstName: null,
    attempts: 1,
    failReason: null,
    deliveryCode: order.status === 'out_for_delivery' ? order.pickupCode : null,
    timeline: events.filter((e) => e.toStatus === 'out_for_delivery' || e.toStatus === 'delivered').map((e) => ({ status: e.toStatus, at: e.at.toISOString() })),
  };
}

const storeAddressLine = (store: { addressStreet?: string | null; addressNumber?: string | null; addressNeighborhood?: string | null; addressCityName?: string | null }): string =>
  [store.addressStreet, store.addressNumber, store.addressNeighborhood, store.addressCityName].filter(Boolean).join(', ');

function checkoutChange(c: { variantId: string; name: string; warning: Record<string, unknown> }) {
  const w = c.warning as { code: string; fromCents?: number; toCents?: number; requestedQuantity?: number; maxQuantity?: number };
  const base = { variantId: c.variantId, name: c.name };
  switch (w.code) {
    case 'PRICE_CHANGED':
      return { kind: 'PRICE_CHANGED', ...base, fromCents: w.fromCents, toCents: w.toCents };
    case 'QUANTITY_EXCEEDS_STOCK':
      return { kind: 'QUANTITY_REDUCED', ...base, fromQuantity: w.requestedQuantity, toQuantity: w.maxQuantity };
    case 'OUT_OF_STOCK':
      return { kind: 'OUT_OF_STOCK', ...base };
    default:
      return { kind: 'UNAVAILABLE', ...base };
  }
}

function isUniqueViolation(error: unknown, constraint: string): boolean {
  const e = error as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
  return (e.code === '23505' && e.constraint === constraint) || (e.cause?.code === '23505' && e.cause.constraint === constraint);
}


export interface CancelRequestView {
  id: string;
  status: 'pending' | 'approved' | 'refused' | 'superseded';
  reason: string | null;
  requestedAt: string;
  /** Até quando a loja decide; passado o prazo o admin decide. */
  respondBy: string;
  decidedAt: string | null;
  decidedBy: 'store' | 'admin' | 'system' | null;
  decisionNote: string | null;
}

function presentCancelRequest(row: typeof orderCancelRequests.$inferSelect, timeoutMin: number): CancelRequestView {
  return {
    id: row.id,
    status: row.status,
    reason: row.reason,
    requestedAt: row.requestedAt.toISOString(),
    respondBy: new Date(row.requestedAt.getTime() + timeoutMin * 60_000).toISOString(),
    decidedAt: row.decidedAt?.toISOString() ?? null,
    decidedBy: row.decidedBy,
    decisionNote: row.decisionNote,
  };
}
