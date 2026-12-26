/**
 * Máquina de estados do pedido (RN-07), explícita e validada no servidor. Toda transição grava evento (de, para, ator,
 * motivo). Não há retrocesso; correção administrativa é cancelamento com motivo (auditado).
 */
export const ORDER_STATUSES = ['awaiting_payment', 'received', 'accepted', 'in_preparation', 'ready_for_collection', 'out_for_delivery', 'ready_for_pickup', 'delivered', 'cancelled', 'refused', 'expired'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type OrderActor = 'customer' | 'store' | 'system' | 'admin';
export type OrderMode = 'delivery' | 'pickup';
/** Quem leva a entrega (ADR-021): `webag` = motoboy da logística (DEC-036); `store` = a própria loja (modo direto, DEC-148). */
export type DeliveryBy = 'webag' | 'store';
/** `direct` = pedido sem pagamento no app, pago (ou, no teste, simulado) direto à loja. Cada pedido grava o modo em que nasceu (RN-T01). */
export type Settlement = 'in_app' | 'direct';

export const TERMINAL_STATUSES: readonly OrderStatus[] = ['delivered', 'cancelled', 'refused', 'expired'];
/** `scope=active` da lista do cliente: de `awaiting_payment` a `ready_for_pickup`. */
export const ACTIVE_STATUSES: readonly OrderStatus[] = ['awaiting_payment', 'received', 'accepted', 'in_preparation', 'ready_for_collection', 'out_for_delivery', 'ready_for_pickup'];
/** Estados em que há dinheiro pago a devolver se o pedido for encerrado sem entrega. */
export const PAID_STATUSES: readonly OrderStatus[] = ['received', 'accepted', 'in_preparation', 'ready_for_collection', 'out_for_delivery', 'ready_for_pickup', 'delivered'];

interface Rule {
  to: OrderStatus;
  actors: readonly OrderActor[];
  /** Só para o modo indicado (retirada x entrega). */
  mode?: OrderMode;
  /** Só quando a entrega é feita por quem está aqui. */
  by?: DeliveryBy;
}

const RULES: Record<OrderStatus, readonly Rule[]> = {
  awaiting_payment: [
    { to: 'received', actors: ['system'] }, // pagamento aprovado (webhook/conciliação)
    { to: 'expired', actors: ['system'] },
    { to: 'cancelled', actors: ['customer', 'system', 'admin'] },
  ],
  received: [
    { to: 'accepted', actors: ['store', 'admin'] },
    { to: 'refused', actors: ['store'] },
    { to: 'cancelled', actors: ['customer', 'system', 'admin'] }, // sistema = timeout de aceite
  ],
  accepted: [
    { to: 'in_preparation', actors: ['store', 'admin'] },
    // DEC-036: na entrega Webag o papel da loja termina em "pronto para coleta"; o resto é da logística.
    { to: 'ready_for_collection', actors: ['store', 'admin'], mode: 'delivery', by: 'webag' },
    { to: 'out_for_delivery', actors: ['store', 'admin'], mode: 'delivery', by: 'store' },
    { to: 'ready_for_pickup', actors: ['store', 'admin'], mode: 'pickup' },
    { to: 'cancelled', actors: ['customer', 'store', 'admin'] },
  ],
  in_preparation: [
    { to: 'ready_for_collection', actors: ['store', 'admin'], mode: 'delivery', by: 'webag' },
    { to: 'out_for_delivery', actors: ['store', 'admin'], mode: 'delivery', by: 'store' },
    { to: 'ready_for_pickup', actors: ['store', 'admin'], mode: 'pickup' },
    { to: 'cancelled', actors: ['store', 'admin'] }, // cliente só por solicitação aprovada (RN-08)
  ],
  ready_for_collection: [
    { to: 'out_for_delivery', actors: ['admin', 'system'], mode: 'delivery' }, // motoboy coletou (logística)
    { to: 'in_preparation', actors: ['store', 'admin'], mode: 'delivery' }, // "voltar para separação": a loja só enquanto não há motoboy (o serviço confere)
    { to: 'cancelled', actors: ['admin'] },
  ],
  out_for_delivery: [
    { to: 'delivered', actors: ['admin', 'system'] }, // a loja NÃO marca entregue na entrega Webag
    { to: 'delivered', actors: ['store'], mode: 'delivery', by: 'store' }, // entrega da própria loja: com o código do cliente
    { to: 'cancelled', actors: ['admin'] },
    { to: 'cancelled', actors: ['store'], mode: 'delivery', by: 'store' }, // cliente ausente ou entrega desfeita pela loja
  ],
  ready_for_pickup: [
    { to: 'delivered', actors: ['store', 'system', 'admin'] },
    { to: 'cancelled', actors: ['admin', 'store', 'system'] }, // sistema: retirada não feita no prazo
  ],
  delivered: [],
  cancelled: [],
  refused: [],
  expired: [],
};

const applies = (rule: Rule, actor: OrderActor, mode: OrderMode, deliveryBy: DeliveryBy): boolean => rule.actors.includes(actor) && (rule.mode === undefined || rule.mode === mode) && (rule.by === undefined || rule.by === deliveryBy);

export function canTransition(from: OrderStatus, to: OrderStatus, actor: OrderActor, mode: OrderMode, deliveryBy: DeliveryBy = 'webag'): boolean {
  return RULES[from].some((rule) => rule.to === to && applies(rule, actor, mode, deliveryBy));
}

/** Próximos estados possíveis para o ator (sem considerar permissão de membro, que é do controller). */
export function nextStatuses(from: OrderStatus, actor: OrderActor, mode: OrderMode, deliveryBy: DeliveryBy = 'webag'): OrderStatus[] {
  return [...new Set(RULES[from].filter((r) => applies(r, actor, mode, deliveryBy)).map((r) => r.to))];
}

export const isTerminal = (status: OrderStatus): boolean => TERMINAL_STATUSES.includes(status);

export type CustomerAction = 'cancel' | 'request_cancel' | 'contact_store' | 'rate' | 'report_not_received' | 'request_exchange';

/** O que o cliente pode fazer agora (`allowedActions` do contrato). */
export function customerActions(status: OrderStatus): CustomerAction[] {
  switch (status) {
    case 'awaiting_payment':
    case 'received':
    case 'accepted':
      return ['cancel', 'contact_store'];
    case 'in_preparation':
      return ['request_cancel', 'contact_store'];
    case 'ready_for_collection':
      return ['contact_store'];
    case 'out_for_delivery':
      return ['contact_store', 'report_not_received'];
    case 'ready_for_pickup':
      return ['contact_store'];
    case 'delivered':
      return ['contact_store', 'rate', 'request_exchange'];
    default:
      return [];
  }
}

/** Estorno é devido ao encerrar sem entrega um pedido que já foi pago (RN-08). */
export const refundDueOnCancel = (from: OrderStatus): boolean => PAID_STATUSES.includes(from) && from !== 'delivered';
