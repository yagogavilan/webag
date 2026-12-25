import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { sql } from 'drizzle-orm';
import type { Env } from '../../platform/config/env.js';
import { DRIZZLE, type Db } from '../../platform/database/database.module.js';
import { AppError } from '../../platform/http/app-error.js';
import { FeatureFlagsService } from '../admin/index.js';

const FLAG = 'pagamento_no_app';

/** ADR-021 / WB-401 C4 e C5: o que o admin vê antes de ligar o pagamento no app, e a confirmação quando ligar esconderia lojas. */
@Injectable()
export class PaymentModeService implements OnModuleInit {
  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly flags: FeatureFlagsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  onModuleInit(): void {
    this.flags.registerGuard(FLAG, async ({ enabled, confirm }) => {
      if (!enabled || confirm || (await this.flags.paymentInApp())) return;
      const storesAffected = await this.storesWithoutAccount();
      if (storesAffected > 0) {
        throw new AppError(409, 'CONFIRMATION_REQUIRED', 'Confirme a mudança', { detail: `${storesAffected} loja(s) aprovada(s) sem conta de recebimento vão sumir do app.`, extensions: { storesAffected } });
      }
    });
  }

  private async storesWithoutAccount(): Promise<number> {
    const res = await this.db.execute<{ n: number }>(sql`
      select count(*)::int as n from stores s
       where s.status = 'approved' and not exists (select 1 from payment_accounts pa where pa.store_id = s.id and pa.status = 'active')`);
    return res.rows[0]?.n ?? 0;
  }

  async view() {
    const [inApp, flagEnabled, storesWithoutPaymentAccount, open] = await Promise.all([
      this.flags.paymentInApp(),
      this.flags.storedValue(FLAG),
      this.storesWithoutAccount(),
      this.db.execute<{ n: number }>(sql`select count(*)::int as n from orders where settlement = 'direct' and status not in ('delivered', 'cancelled', 'refused', 'expired')`),
    ]);
    return {
      inApp,
      flagEnabled,
      /** SEC-237: há provedor e a flag está gravada ligada, mas ninguém a confirmou para este provedor; o super admin precisa ligar de novo. */
      confirmationRequired: flagEnabled && !inApp && this.flags.paymentProviderConfigured,
      provider: this.config.get('PAYMENT_PROVIDER', { infer: true }),
      providerConfigured: this.flags.paymentProviderConfigured,
      storesWithoutPaymentAccount,
      openDirectOrders: open.rows[0]?.n ?? 0,
    };
  }
}
