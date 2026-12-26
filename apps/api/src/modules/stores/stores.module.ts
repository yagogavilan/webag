import { DeliveryQuoteRegistry } from './delivery-quote.registry.js';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../platform/config/env.js';
import { AdminModule } from '../admin/index.js';
import { FinanceModule } from '../finance/index.js';
import { IdentityModule } from '../identity/index.js';
import { MediaModule } from '../media/index.js';
import { PaymentsModule, selectByPaymentProvider } from '../payments/index.js';
import { AdminStoreEditController, StoreAdminChangesController } from './admin-store-edit.controller.js';
import { AdminStoreEditService } from './admin-store-edit.service.js';
import { AdminViewAsController } from './admin-view-as.controller.js';
import { AdminStoresController } from './admin-stores.controller.js';
import { AdminStoresService } from './admin-stores.service.js';
import { AdminExposureController, StoreExposureController } from './exposure-limit.controllers.js';
import { ExposureLimitService } from './exposure-limit.service.js';
import { FakeGeocodingProvider, GEOCODING_PROVIDER, HttpGeocodingProvider } from './geocoding.js';
import { DisabledPaymentOAuthProvider, FakePaymentOAuthProvider, MercadoPagoOAuthProvider, PAYMENT_OAUTH_PROVIDER, PaymentAccountService, type PaymentOAuthProvider } from './payment-account.service.js';
import { StoreSettingsService } from './store-settings.service.js';
import { CepController, StorePaymentController, StoreTeamController, StoresController } from './stores.controllers.js';
import { StoresService } from './stores.service.js';
import { TeamService } from './team.service.js';
import { PaymentModeController } from './payment-mode.controller.js';
import { PaymentModeService } from './payment-mode.service.js';

@Module({
  imports: [AdminModule, FinanceModule, IdentityModule, MediaModule, PaymentsModule],
  controllers: [AdminViewAsController, AdminStoreEditController, StoreAdminChangesController, StoresController, CepController, StorePaymentController, StoreTeamController, AdminStoresController, StoreExposureController, AdminExposureController, PaymentModeController],
  providers: [
    DeliveryQuoteRegistry,
    PaymentModeService,
    StoresService,
    StoreSettingsService,
    PaymentAccountService,
    TeamService,
    AdminStoresService,
    AdminStoreEditService,
    ExposureLimitService,
    FakeGeocodingProvider,
    HttpGeocodingProvider,
    FakePaymentOAuthProvider,
    MercadoPagoOAuthProvider,
    DisabledPaymentOAuthProvider,
    {
      provide: GEOCODING_PROVIDER,
      inject: [ConfigService, FakeGeocodingProvider, HttpGeocodingProvider],
      useFactory: (config: ConfigService<Env, true>, fake: FakeGeocodingProvider, http: HttpGeocodingProvider) => (config.get('GEOCODING_PROVIDER', { infer: true }) === 'http' ? http : fake),
    },
    {
      provide: PAYMENT_OAUTH_PROVIDER,
      inject: [ConfigService, FakePaymentOAuthProvider, MercadoPagoOAuthProvider, DisabledPaymentOAuthProvider],
      useFactory: (config: ConfigService<Env, true>, fake: FakePaymentOAuthProvider, mp: MercadoPagoOAuthProvider, none: DisabledPaymentOAuthProvider) =>
        selectByPaymentProvider<PaymentOAuthProvider>(config.get('PAYMENT_PROVIDER', { infer: true }), { fake, mercadopago: mp, none }),
    },
  ],
  exports: [StoresService, AdminStoresService, AdminStoreEditService, DeliveryQuoteRegistry, ExposureLimitService, StoreSettingsService, TeamService, GEOCODING_PROVIDER],
})
export class StoresModule {}
