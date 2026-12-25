import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../platform/config/env.js';
import { AdminModule } from '../admin/index.js';
import { PaymentsAdminController, WebhooksController } from './payments.controllers.js';
import { SellerCredentialsRegistry } from './seller-credentials.js';
import { PaymentsService } from './payments.service.js';
import { PAYMENT_PROVIDER, selectByPaymentProvider, type PaymentProvider } from './payment-provider.js';
import { DisabledPaymentProvider } from './providers/disabled.provider.js';
import { FakePaymentProvider } from './providers/fake.provider.js';
import { MercadoPagoPaymentProvider } from './providers/mercadopago.provider.js';

@Module({
  imports: [AdminModule],
  controllers: [WebhooksController, PaymentsAdminController],
  providers: [
    SellerCredentialsRegistry,
    FakePaymentProvider,
    MercadoPagoPaymentProvider,
    DisabledPaymentProvider,
    {
      provide: PAYMENT_PROVIDER,
      inject: [ConfigService, FakePaymentProvider, MercadoPagoPaymentProvider, DisabledPaymentProvider],
      // PAYMENT_PROVIDER=fake em produção nem chega aqui: o env falha no boot (SEC-036).
      useFactory: (config: ConfigService<Env, true>, fake: FakePaymentProvider, mp: MercadoPagoPaymentProvider, none: DisabledPaymentProvider): PaymentProvider =>
        selectByPaymentProvider<PaymentProvider>(config.get('PAYMENT_PROVIDER', { infer: true }), { fake, mercadopago: mp, none }),
    },
    PaymentsService,
  ],
  exports: [PaymentsService, FakePaymentProvider, PAYMENT_PROVIDER, SellerCredentialsRegistry],
})
export class PaymentsModule {}
