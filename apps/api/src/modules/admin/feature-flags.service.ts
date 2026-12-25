import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq } from 'drizzle-orm';
import type { RequestContext } from '../../platform/auth/decorators.js';
import type { Env } from '../../platform/config/env.js';
import { DRIZZLE, type Db } from '../../platform/database/database.module.js';
import { AppError, errors } from '../../platform/http/app-error.js';
import { AuditService } from './audit.service.js';
import { featureFlags } from './db/schema.js';
import { FEATURE_FLAG_DEFINITIONS, FLAG_KEYS, PAYMENT_IN_APP_FLAG } from './feature-flags.definitions.js';

export interface FlagView {
  key: string;
  enabled: boolean;
  description: string;
  updatedAt: string | null;
}

/** Conferência registrada por outro módulo antes de gravar uma flag (lança para recusar). */
export type FlagGuard = (change: { enabled: boolean; confirm: boolean; reason: string | undefined }, ctx: RequestContext) => Promise<void>;

@Injectable()
export class FeatureFlagsService {
  private readonly guards = new Map<string, FlagGuard>();

  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly audit: AuditService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Há provedor de pagamento configurado (`PAYMENT_PROVIDER` diferente de `none`). */
  get paymentProviderConfigured(): boolean {
    return this.config.get('PAYMENT_PROVIDER', { infer: true }) !== 'none';
  }

  /**
   * ADR-021: valor EFETIVO do modo de pagamento (flag `pagamento_no_app` E provedor configurado). `false` = modo direto: pedido sem
   * PaymentProvider, comissão simulada, loja visível sem conta de recebimento e entrega pela própria loja.
   */
  paymentInApp(): Promise<boolean> {
    return this.isEnabled(PAYMENT_IN_APP_FLAG);
  }

  /** O valor gravado, sem a condição do provedor (só para o painel). */
  async storedValue(key: string): Promise<boolean> {
    const [row] = await this.db.select().from(featureFlags).where(eq(featureFlags.key, key));
    return row?.enabled ?? FEATURE_FLAG_DEFINITIONS.find((d) => d.key === key)?.default ?? false;
  }

  registerGuard(key: string, guard: FlagGuard): void {
    this.guards.set(key, guard);
  }

  async list(): Promise<FlagView[]> {
    const rows = await this.db.select().from(featureFlags);
    const byKey = new Map(rows.map((row) => [row.key, row]));
    return FEATURE_FLAG_DEFINITIONS.map((definition) => {
      const row = byKey.get(definition.key);
      return {
        key: definition.key,
        enabled: (row?.enabled ?? definition.default) && (definition.key !== PAYMENT_IN_APP_FLAG || this.paymentProviderConfigured),
        description: definition.description,
        updatedAt: row?.updatedAt.toISOString() ?? null,
      };
    });
  }

  /** Mapa chave → ligada, para o app (cache de até 60 s no cliente, WB-120 C4). */
  async publicMap(): Promise<Record<string, boolean>> {
    return Object.fromEntries((await this.list()).map((flag) => [flag.key, flag.enabled]));
  }

  async isEnabled(key: string): Promise<boolean> {
    const found = (await this.list()).find((flag) => flag.key === key);
    if (!found) throw new Error(`Feature flag desconhecida: ${key}`);
    return found.enabled;
  }

  async set(key: string, enabled: boolean, ctx: RequestContext, reason?: string, confirm = false): Promise<FlagView> {
    const definition = FEATURE_FLAG_DEFINITIONS.find((flag) => flag.key === key);
    if (!definition || !FLAG_KEYS.has(key)) throw errors.notFound('Feature flag não encontrada.');
    if (key === PAYMENT_IN_APP_FLAG) {
      // WB-401 C4/C6: motivo obrigatório; ligar sem provedor é recusado. A rota já exige super admin (com segundo fator na sessão).
      if (!reason) throw errors.validation([{ field: 'reason', message: 'Informe o motivo.' }]);
      if (enabled && !this.paymentProviderConfigured) throw new AppError(409, 'PAYMENT_PROVIDER_NOT_CONFIGURED', 'Configure o Mercado Pago antes', { detail: 'Configure o Mercado Pago antes de ligar o pagamento no app.' });
    }
    await this.guards.get(key)?.({ enabled, confirm, reason }, ctx);
    await this.db.transaction(async (tx) => {
      const [current] = await tx.select().from(featureFlags).where(eq(featureFlags.key, key)).for('update');
      const before = current?.enabled ?? definition.default;
      await tx
        .insert(featureFlags)
        .values({ key, enabled, description: definition.description, updatedBy: ctx.principal?.userId ?? null })
        .onConflictDoUpdate({
          target: featureFlags.key,
          set: { enabled, updatedAt: new Date(), updatedBy: ctx.principal?.userId ?? null },
        });
      await this.audit.record(tx, ctx, {
        action: 'feature_flag.set',
        targetType: 'feature_flag',
        targetId: key,
        before: { enabled: before },
        after: { enabled },
        reason,
      });
    });
    const view = (await this.list()).find((flag) => flag.key === key);
    if (!view) throw errors.notFound();
    return view;
  }

  /** Seed idempotente. */
  async ensureDefaults(): Promise<void> {
    await this.db
      .insert(featureFlags)
      .values(FEATURE_FLAG_DEFINITIONS.map((flag) => ({ key: flag.key, enabled: flag.default, description: flag.description })))
      .onConflictDoNothing();
  }
}
