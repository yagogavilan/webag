import { Injectable } from '@nestjs/common';
import { AppError } from '../../../platform/http/app-error.js';
import type { PaymentProvider, ProviderPayment, WebhookNotification } from '../payment-provider.js';

const unavailable = (): never => {
  throw new AppError(503, 'PAYMENT_PROVIDER_NOT_CONFIGURED', 'Pagamento no app desligado', { detail: 'Nada foi cobrado.' });
};

/**
 * `PAYMENT_PROVIDER=none` (ADR-021): a plataforma roda sem provedor e sem nenhuma credencial; o pedido é pago direto à loja e nunca passa
 * por aqui. Se algo tentar cobrar, estornar ou notificar, falha alto (503; webhook 401) em vez de fingir que deu certo.
 */
@Injectable()
export class DisabledPaymentProvider implements PaymentProvider {
  readonly name = 'none' as const;

  createPayment(): Promise<ProviderPayment> {
    return Promise.resolve().then(unavailable);
  }

  getPayment(): Promise<ProviderPayment | null> {
    return Promise.resolve(null);
  }

  refund(): Promise<{ providerRefundId: string; amountCents: number }> {
    return Promise.resolve().then(unavailable);
  }

  expectedReceiverId(): null {
    return null;
  }

  verifyWebhook(): WebhookNotification {
    throw new AppError(401, 'WEBHOOK_SIGNATURE_INVALID', 'Assinatura inválida');
  }
}
