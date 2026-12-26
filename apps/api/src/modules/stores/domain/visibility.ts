import type { StoreStatus } from './state.js';

export interface VisibilityInput {
  status: StoreStatus;
  paymentAccountActive: boolean;
  activeProducts: number;
  /** ADR-021: `false` no modo direto (sem pagamento no app), em que a conta de recebimento não é exigida. Padrão `true`. */
  paymentAccountRequired?: boolean;
}

/** RN-03 / HIP-030: aprovada, conta de recebimento ativa (só com pagamento no app) e 1+ produto ativo (suspensa nunca aparece). */
export function isStoreVisible(input: VisibilityInput): boolean {
  return input.status === 'approved' && (input.paymentAccountRequired === false || input.paymentAccountActive) && input.activeProducts >= 1;
}
