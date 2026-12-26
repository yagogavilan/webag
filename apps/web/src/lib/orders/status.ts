import type { OrderAdvanceStatus, OrderStatus, StoreOrderAction } from '@/lib/api/orders';

/** Rótulos do painel do lojista (onda-4 §0.2): os mesmos do cliente, com "Aguardando você" para os novos. */
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  awaiting_payment: 'Aguardando pagamento',
  received: 'Aguardando você',
  accepted: 'Pedido aceito',
  in_preparation: 'Em separação',
  ready_for_collection: 'Pronto para coleta',
  out_for_delivery: 'Com o entregador',
  ready_for_pickup: 'Pronto para retirar',
  delivered: 'Entregue',
  cancelled: 'Cancelado',
  refused: 'Recusado',
  expired: 'Pagamento vencido',
};

export type OrderTone = 'info' | 'success' | 'danger' | 'warning' | 'neutral';
export const ORDER_STATUS_TONE: Record<OrderStatus, OrderTone> = {
  awaiting_payment: 'warning',
  received: 'info',
  accepted: 'info',
  in_preparation: 'info',
  ready_for_collection: 'success',
  out_for_delivery: 'info',
  ready_for_pickup: 'success',
  delivered: 'success',
  cancelled: 'danger',
  refused: 'danger',
  expired: 'neutral',
};

/** Colunas do painel: Novos, Em separação, Prontos (para coleta ou retirada). O que vem depois da coleta é da logística (DEC-036). */
export type OrderGroup = 'new' | 'preparing' | 'ready';
export const ORDER_GROUPS: readonly OrderGroup[] = ['new', 'preparing', 'ready'];
export const ORDER_GROUP_LABEL: Record<OrderGroup, string> = { new: 'Novos', preparing: 'Em separação', ready: 'Prontos' };
export const DIRECT_GROUP_LABEL: Record<OrderGroup, string> = { new: 'Novos', preparing: 'Em preparo', ready: 'A entregar' };

export function groupOf(status: OrderStatus): OrderGroup | null {
  if (status === 'received') return 'new';
  if (status === 'accepted' || status === 'in_preparation') return 'preparing';
  if (status === 'ready_for_collection' || status === 'out_for_delivery' || status === 'ready_for_pickup') return 'ready';
  return null;
}

export const isFinished = (status: OrderStatus): boolean => status === 'delivered' || status === 'cancelled' || status === 'refused' || status === 'expired';

export interface NextStep {
  /** Ação da API que o botão executa. */
  action: Extract<StoreOrderAction, 'prepare' | 'dispatch' | 'ready' | 'complete'>;
  label: string;
  /** Destino enviado a `POST /status`. */
  to: OrderAdvanceStatus;
}

type StepOrder = { mode: 'delivery' | 'pickup'; allowedActions: StoreOrderAction[]; deliveryBy?: 'webag' | 'store' | undefined };

function readyStep(order: StepOrder): NextStep | null {
  if (!order.allowedActions.includes('ready')) return null;
  if (order.mode === 'delivery') return { action: 'ready', to: 'ready_for_collection', label: 'Pronto para coleta' };
  return { action: 'ready', to: 'ready_for_pickup', label: order.deliveryBy === 'store' ? 'Marcar pronto para retirar' : 'Pronto para retirar' };
}

const dispatchStep = (order: StepOrder): NextStep | null => (order.allowedActions.includes('dispatch') ? { action: 'dispatch', to: 'out_for_delivery', label: 'Saiu para entrega' } : null);

/**
 * O próximo passo do pedido (StatusAction, P2): um botão só. Quem manda é `allowedActions` da API; aqui só se escolhe o rótulo.
 * Entrega Webag: a loja termina em "Pronto para coleta" (DEC-036); "saiu" e "entregue" são da logística e nunca aparecem.
 * Entrega da própria loja (ADR-021): "Saiu para entrega" e "Confirmar entrega" com o código do cliente.
 * Retirada: "Pronto para retirar" e depois "Entregar com código".
 */
export function nextStep(order: StepOrder & { status: OrderStatus }): NextStep | null {
  const allowed = new Set(order.allowedActions);
  const onward = dispatchStep(order) ?? readyStep(order);
  switch (order.status) {
    case 'accepted':
      return allowed.has('prepare') ? { action: 'prepare', to: 'in_preparation', label: 'Iniciar separação' } : onward;
    case 'in_preparation':
      return onward;
    case 'out_for_delivery':
      return order.deliveryBy === 'store' && allowed.has('complete') ? { action: 'complete', to: 'delivered', label: 'Confirmar entrega' } : null;
    case 'ready_for_pickup':
      return allowed.has('complete') ? { action: 'complete', to: 'delivered', label: order.deliveryBy === 'store' ? 'Entregar ao cliente' : 'Entregar com código' } : null;
    default:
      return null;
  }
}

/** Atalho em "aceito": pular a separação e ir direto a "pronto" (ou "saiu"). */
export function skipStep(order: StepOrder): NextStep | null {
  const dispatch = dispatchStep(order);
  if (dispatch) return { ...dispatch, label: 'Já saiu para entrega' };
  const ready = readyStep(order);
  if (!ready) return null;
  return { ...ready, label: order.mode === 'delivery' ? 'Já está pronto para coleta' : 'Já está pronto para retirar' };
}

/** Pedido de teste, sem pagamento no app (ADR-021): nada de cobrar, repasse ou "valor de volta". */
export const isDirect = (order: { settlement?: 'in_app' | 'direct' | undefined }): boolean => order.settlement === 'direct';
/** A própria loja leva (marca "saiu" e conclui com o código do cliente). */
export const isStoreDelivery = (order: { mode: 'delivery' | 'pickup'; deliveryBy?: 'webag' | 'store' | undefined }): boolean => order.mode === 'delivery' && order.deliveryBy === 'store';
/** Na entrega da própria loja, `out_for_delivery` é "Saiu para entrega" (não há entregador da Webag). */
export function orderStatusLabel(order: { status: OrderStatus; mode: 'delivery' | 'pickup'; deliveryBy?: 'webag' | 'store' | undefined }): string | undefined {
  return order.status === 'out_for_delivery' && isStoreDelivery(order) ? 'Saiu para entrega' : undefined;
}
/** Comissão não aparece nem soma em recusado, cancelado (inclui cliente ausente) ou vencido (WB-417 C6). */
export const countsCommission = (status: OrderStatus): boolean => status !== 'cancelled' && status !== 'refused' && status !== 'expired';

/**
 * DEC-169 (spec v1.2 §4.1): no extrato e nas listas do admin, só o pedido de teste entregue tem valor.
 * `null` = entregue; nos demais, o selo e a dica visível dizem por quê.
 */
export function notCounted(status: string): { pending: boolean; label: string; hint: string } | null {
  if (status === 'delivered') return null;
  return countsCommission(status as OrderStatus)
    ? { pending: true, label: 'Ainda não conta', hint: 'Passa a contar quando o pedido for entregue.' }
    : { pending: false, label: 'Não conta', hint: 'Pedido recusado ou cancelado.' };
}

/** Hora em que o pedido "chegou" para a loja: o pagamento aprovado (a loja nem vê o que não foi pago). */
export const arrivedAt = (order: { paidAt: string | null; createdAt: string }): string => order.paidAt ?? order.createdAt;

export type ElapsedTone = 'normal' | 'warning' | 'danger';
/** A partir de 5 min em alerta; a partir de 8 min em erro (onda-4 P1). Sempre com ícone, nunca só cor. */
export function elapsedTone(minutes: number): ElapsedTone {
  if (minutes >= 8) return 'danger';
  if (minutes >= 5) return 'warning';
  return 'normal';
}

/** "agora", "há 2 min", "há 1 h 05 min". */
export function formatElapsed(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `há ${hours} h ${String(minutes % 60).padStart(2, '0')} min`;
}

/** "9:12" até o cancelamento automático; zera em "0:00". */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** "Sincronizado há 3 s" / "há 2 min". */
export function formatSyncAge(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return `há ${seconds} s`;
  return `há ${Math.floor(seconds / 60)} min`;
}

export const ACTOR_LABEL: Record<'customer' | 'store' | 'system' | 'admin', string> = { customer: 'Cliente', store: 'Loja', system: 'Webag (automático)', admin: 'Webag' };

/** Motivos de recusa (P1). `other` exige texto de até 140 caracteres. */
export const REFUSE_REASONS = [
  { id: 'out_of_stock', label: 'Sem estoque' },
  { id: 'closing', label: 'Loja fechando' },
  { id: 'out_of_area', label: 'Fora da área' },
  { id: 'order_problem', label: 'Problema no pedido' },
  { id: 'other', label: 'Outro' },
] as const;
export type RefuseReasonId = (typeof REFUSE_REASONS)[number]['id'];
export const REFUSE_OTHER_MAX = 140;

/** Texto enviado à API (`reason`, 3 a 200). Devolve `null` quando falta o texto de "Outro". */
export function refuseReasonText(id: RefuseReasonId | null, other: string): string | null {
  if (!id) return null;
  if (id === 'other') {
    const text = other.trim();
    return text.length >= 3 ? `Outro: ${text}`.slice(0, 200) : null;
  }
  return REFUSE_REASONS.find((reason) => reason.id === id)?.label ?? null;
}

/** Primeiro nome já vem da API; o telefone só vira link do WhatsApp com DDD + número (10 ou 11 dígitos). */
export function whatsappHref(phone: string | null): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  const national = digits.startsWith('55') && digits.length > 11 ? digits.slice(2) : digits;
  return national.length === 10 || national.length === 11 ? `https://wa.me/55${national}` : null;
}

/** "(11) 91234-5678" a partir dos dígitos; devolve o texto original se não for um telefone brasileiro. */
export function formatPhone(phone: string | null): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  const national = digits.startsWith('55') && digits.length > 11 ? digits.slice(2) : digits;
  if (national.length === 11) return `(${national.slice(0, 2)}) ${national.slice(2, 7)}-${national.slice(7)}`;
  if (national.length === 10) return `(${national.slice(0, 2)}) ${national.slice(2, 6)}-${national.slice(6)}`;
  return phone ?? '';
}

/** "M · Preto" a partir dos atributos da variação. */
export function attributesText(attributes: Record<string, string>): string {
  return Object.values(attributes).join(' · ');
}

/** Endereço de entrega (o contrato o descreve como objeto livre): junta o que existir, na ordem de leitura. */
export function addressLines(address: Record<string, unknown>): string[] {
  const text = (key: string): string => (typeof address[key] === 'string' ? (address[key] as string).trim() : '');
  const street = [text('street'), text('number')].filter(Boolean).join(', ');
  const place = [text('neighborhood'), [text('city'), text('state')].filter(Boolean).join(' - ')].filter(Boolean).join(', ');
  return [street, text('complement'), place, text('cep'), text('reference')].filter(Boolean);
}
