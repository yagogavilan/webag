import { eq } from 'drizzle-orm';
import { vi } from 'vitest';
import { auditLog, featureFlags } from '../src/platform/database/schema.js';
import { bearer, createTestApp, type TestContext } from './helpers/app.js';
import { createAdmin, type TestAdmin } from './helpers/fixtures.js';

// SEC-237: a API sobe com um provedor de verdade (credenciais falsas; nada é chamado). Precisa valer antes do import do AppModule.
const previous = vi.hoisted(() => {
  const keys = ['PAYMENT_PROVIDER', 'MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET', 'MP_CLIENT_ID', 'MP_CLIENT_SECRET', 'MP_OAUTH_REDIRECT_URI'] as const;
  const before = keys.map((k) => [k, process.env[k]] as const);
  Object.assign(process.env, { PAYMENT_PROVIDER: 'mercadopago', MP_ACCESS_TOKEN: 'TEST-token-so-de-teste', MP_WEBHOOK_SECRET: 'segredo-so-de-teste-123456', MP_CLIENT_ID: '1', MP_CLIENT_SECRET: 'segredo-so-de-teste', MP_OAUTH_REDIRECT_URI: 'https://painel.webag.test/oauth' });
  return before;
});

describe('SEC-237: trocar o provedor de pagamento não liga o pagamento sozinho', () => {
  let ctx: TestContext;
  let superAdmin: TestAdmin;

  beforeAll(async () => {
    ctx = await createTestApp();
    superAdmin = await createAdmin(ctx, 'super_admin');
  });
  afterAll(async () => {
    await ctx.db.delete(featureFlags).where(eq(featureFlags.key, 'pagamento_no_app'));
    await ctx.close();
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  const mode = async () => (await ctx.http.get('/v1/admin/payment-mode').set(bearer(superAdmin.accessToken)).expect(200)).body;
  const appFlag = async () => (await ctx.http.get('/v1/config/flags').expect(200)).body.flags.pagamento_no_app as boolean;
  const set = (enabled: boolean) => ctx.http.put('/v1/admin/feature-flags/pagamento_no_app').set(bearer(superAdmin.accessToken)).send({ enabled, reason: 'ligar o pagamento real', confirm: true }).expect(200);

  it('sem linha ou só com o padrão semeado fica desligado até o super admin confirmar, com auditoria', async () => {
    await ctx.db.delete(featureFlags).where(eq(featureFlags.key, 'pagamento_no_app'));
    expect(await mode()).toMatchObject({ inApp: false, flagEnabled: true, confirmationRequired: true, provider: 'mercadopago', providerConfigured: true });
    // O que o seed grava (padrão ligado, sem ninguém confirmar).
    await ctx.db.insert(featureFlags).values({ key: 'pagamento_no_app', enabled: true, description: 'seed' });
    expect(await appFlag()).toBe(false);
    // Confirmada para outro provedor (ex.: depois de uma troca) também não vale.
    await ctx.db.update(featureFlags).set({ confirmedProvider: 'fake' }).where(eq(featureFlags.key, 'pagamento_no_app'));
    expect(await appFlag()).toBe(false);

    await set(true);
    expect(await mode()).toMatchObject({ inApp: true, confirmationRequired: false });
    const trail = await ctx.db.select().from(auditLog).where(eq(auditLog.targetId, 'pagamento_no_app')).orderBy(auditLog.id);
    expect(trail.at(-1)!.after).toMatchObject({ enabled: true, paymentProvider: 'mercadopago' });

    await set(false);
    expect(await mode()).toMatchObject({ inApp: false, flagEnabled: false, confirmationRequired: false });
  });
});
