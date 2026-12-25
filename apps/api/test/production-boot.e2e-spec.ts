import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import pg from 'pg';
import { vi } from 'vitest';
import { TEST_ENV } from './test-env.js';

/**
 * D-06: em produção a API recusa subir com papel de banco superusuário/dono. O banco de teste é acessado, aqui, como `webag_app` (criado pelo global-setup
 * quando o usuário do teste é superusuário); sem o papel (ambiente sem superusuário) cai para a URL do teste.
 */
async function productionDatabaseUrl(): Promise<string> {
  const probe = new pg.Client({ connectionString: TEST_ENV.appDatabaseUrl });
  try {
    await probe.connect();
    await probe.end();
    return TEST_ENV.appDatabaseUrl;
  } catch {
    return TEST_ENV.databaseUrl;
  }
}
const PROD_DATABASE_URL = await productionDatabaseUrl();
// SEC-212: com REQUIRE_DB_ROLES=1 (CI) o caso D-06 abaixo não pode ser pulado em silêncio: sem o papel `webag_app` o arquivo inteiro falha.
if (PROD_DATABASE_URL === TEST_ENV.databaseUrl && process.env.REQUIRE_DB_ROLES === '1') throw new Error('REQUIRE_DB_ROLES=1, mas o papel webag_app não conecta ao banco de teste: o caso D-06 do production-boot seria pulado');

/**
 * SEC-036 / SEC-080: em produção o módulo /v1/dev/* nem é registrado (404, não 403), o provedor fake não sobe e
 * configuração insegura derruba o boot. Cada caso importa o AppModule de novo com o NODE_ENV desejado.
 */
describe('Boot em produção (SEC-036, SEC-080)', () => {
  const saved = { ...process.env };
  const productionEnv = {
    NODE_ENV: 'production',
    DATABASE_URL: PROD_DATABASE_URL,
    REDIS_URL: TEST_ENV.redisUrl,
    JWT_ACCESS_SECRET: 'a-very-long-random-production-secret-0123456789',
    AUTH_HMAC_KEY: 'another-very-long-random-production-hmac-key-9876543210',
    CODE_HMAC_KEY: 'code-hmac-very-long-random-production-key-1111111111',
    RECOVERY_HMAC_KEY: 'recovery-hmac-very-long-random-production-key-2222222',
    MFA_ENC_KEY: 'yet-another-very-long-random-production-mfa-key-1234567890',
    COUPON_FRAUD_HMAC_KEY: 'coupon-fraud-hmac-very-long-random-production-key-77777777',
    TRUST_PROXY: '1',
    API_PUBLIC_URL: 'https://api.webag.com.br',
    WEB_PUBLIC_URL: 'https://webag.com.br',
    ADMIN_WEB_URL: 'https://admin.webag.com.br',
    LOJISTA_WEB_URL: 'https://lojista.webag.com.br',
    BFF_SHARED_SECRET: 'bff-shared-very-long-random-production-secret-5555555',
    STORAGE_DRIVER: 's3',
    S3_ACCESS_KEY: 'prod-access',
    S3_SECRET_KEY: 'prod-secret-long',
    GEOCODING_PROVIDER: 'http',
    CORS_ORIGINS: 'https://app.webag.com.br',
    PAYMENT_PROVIDER: 'mercadopago',
    MP_ACCESS_TOKEN: 'APP_USR-123',
    MP_WEBHOOK_SECRET: 'segredo-do-webhook-123456',
      MP_CLIENT_ID: '1234567890',
      MP_CLIENT_SECRET: 'client-secret-prod',
      MP_OAUTH_REDIRECT_URI: 'https://app.webag.com.br/conectar-mercado-pago',
    PAYMENT_TOKEN_ENC_KEY: Buffer.alloc(32, 7).toString('base64'),
    LOG_LEVEL: 'silent',
  };

  afterEach(() => {
    process.env = { ...saved };
    vi.resetModules();
  });

  const boot = async (env: Record<string, string>): Promise<NestExpressApplication> => {
    vi.resetModules();
    Object.assign(process.env, env);
    delete process.env.API_DOCS_ENABLED;
    const { AppModule } = await import('../src/app.module.js');
    const { configureApp } = await import('../src/app.setup.js');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true });
    configureApp(app);
    await app.init();
    return app;
  };

  it.skipIf(PROD_DATABASE_URL === TEST_ENV.databaseUrl)('D-06 (DB-01): em produção, com o papel de banco superusuário (ou dono) a API NÃO sobe, e com NODE_ENV ausente também não', async () => {
    await expect(boot({ ...productionEnv, DATABASE_URL: TEST_ENV.databaseUrl })).rejects.toThrow(/D-06.*SUPERUSU/s);
    await expect(boot({ ...productionEnv, DATABASE_URL: TEST_ENV.migratorDatabaseUrl })).rejects.toThrow(/D-06/);
    // NODE_ENV ausente conta como produção para esta checagem (threat model §15.3-4): o env do app cai em `development`, mas o papel inseguro ainda é recusado
    vi.resetModules();
    Object.assign(process.env, { ...productionEnv, DATABASE_URL: TEST_ENV.databaseUrl });
    delete process.env.NODE_ENV;
    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    const app = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true });
    await expect(app.init()).rejects.toThrow(/D-06/);
    await app.close().catch(() => undefined);
    // o papel da API sobe (e é o que os demais testes deste arquivo usam)
    const ok = await boot(productionEnv);
    await request(ok.getHttpServer()).get('/health').expect(200);
    await ok.close();
  });

  it('/v1/dev/payments/* não existe em produção: 404 (nem 401, nem 403)', async () => {
    const app = await boot(productionEnv);
    try {
      const id = randomUUID();
      await request(app.getHttpServer()).post('/v1/dev/payments').send({ amountCents: 100, method: 'pix' }).expect(404);
      await request(app.getHttpServer()).post(`/v1/dev/payments/${id}/approve`).expect(404);
      await request(app.getHttpServer()).get(`/v1/dev/payments/${id}`).expect(404);
      // F1: a rota dev por pedido também não existe em produção (nem com login: 404, não 401/403)
      for (const action of ['approve', 'decline', 'expire']) await request(app.getHttpServer()).post(`/v1/dev/orders/${id}/payment/${action}`).expect(404);
      // /docs desligado em produção por padrão (SEC-080) e o webhook do provedor real continua exigindo assinatura
      await request(app.getHttpServer()).get('/docs/openapi.json').expect(404);
      await request(app.getHttpServer()).post('/v1/webhooks/mercadopago?data.id=1').expect(401);
      const health = await request(app.getHttpServer()).get('/health').expect(200);
      expect(health.headers['strict-transport-security']).toContain('max-age=');
      expect(health.headers['x-content-type-options']).toBe('nosniff');
    } finally {
      await app.close();
    }
  });

  it('APP_ENV=staging (DT-038) sobe com pagamento fake, mas SEM as rotas /v1/dev/payments (SEC-135) e com segredo DEV_* ainda recusado', async () => {
    const staging = { ...productionEnv, APP_ENV: 'staging', PAYMENT_PROVIDER: 'fake', GEOCODING_PROVIDER: 'fake' };
    const app = await boot(staging);
    try {
      await request(app.getHttpServer()).post('/v1/dev/payments').send({ amountCents: 100, method: 'pix' }).expect(404);
      await request(app.getHttpServer()).post(`/v1/dev/payments/${randomUUID()}/approve`).expect(404);
      for (const action of ['approve', 'decline', 'expire']) await request(app.getHttpServer()).post(`/v1/dev/orders/${randomUUID()}/payment/${action}`).expect(404);
    } finally {
      await app.close();
    }
    const { DEV_JWT_ACCESS_SECRET } = await import('../src/platform/config/env.js');
    await expect(boot({ ...staging, JWT_ACCESS_SECRET: DEV_JWT_ACCESS_SECRET })).rejects.toThrow(/JWT_ACCESS_SECRET/);
  });

  it('ADR-021: produção SEM Mercado Pago (PAYMENT_PROVIDER=none) sobe e resolve o provedor desligado, nunca o fake; o OAuth também', async () => {
    for (const key of ['MP_ACCESS_TOKEN', 'MP_WEBHOOK_SECRET', 'MP_CLIENT_ID', 'MP_CLIENT_SECRET', 'MP_OAUTH_REDIRECT_URI', 'MP_PUBLIC_KEY']) delete process.env[key];
    const noMp = Object.fromEntries(Object.entries(productionEnv).filter(([key]) => !key.startsWith('MP_')));
    const app = await boot({ ...noMp, PAYMENT_PROVIDER: 'none' });
    try {
      const { PAYMENT_PROVIDER } = await import('../src/modules/payments/payment-provider.js');
      const { PAYMENT_OAUTH_PROVIDER } = await import('../src/modules/stores/payment-account.service.js');
      expect(app.get<{ name: string }>(PAYMENT_PROVIDER).name).toBe('none');
      expect(app.get<{ name: string }>(PAYMENT_OAUTH_PROVIDER).name).toBe('none');
      await request(app.getHttpServer()).get('/health').expect(200);
      await request(app.getHttpServer()).post('/v1/webhooks/fake?data.id=1').expect(404);
      await request(app.getHttpServer()).post(`/v1/dev/payments/${randomUUID()}/approve`).expect(404);
      const flags = await request(app.getHttpServer()).get('/v1/config/flags').expect(200);
      expect(flags.body.flags.pagamento_no_app).toBe(false);
    } finally {
      await app.close();
    }
  });

  it('NODE_ENV=production com PAYMENT_PROVIDER=fake: o processo não sobe, com erro claro e sem imprimir segredos', async () => {
    let message = '';
    try {
      await boot({ ...productionEnv, PAYMENT_PROVIDER: 'fake' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/PAYMENT_PROVIDER/);
    expect(message).not.toContain(productionEnv.JWT_ACCESS_SECRET);
  });

  it('credencial de teste do Mercado Pago em produção derruba o boot', async () => {
    await expect(boot({ ...productionEnv, MP_ACCESS_TOKEN: 'TEST-abc' })).rejects.toThrow(/MP_ACCESS_TOKEN/);
  });

  it('com Mercado Pago ativo, loja sem conta conectada NÃO cobra (nunca usa o token da plataforma) e nenhuma chamada sai', async () => {
    const app = await boot(productionEnv);
    try {
      const { PaymentsService } = await import('../src/modules/payments/payments.service.js');
      await expect(app.get(PaymentsService).createPayment({ externalReference: 'x', method: 'pix', amountCents: 1000, storeId: randomUUID() })).rejects.toMatchObject({
        code: 'STORE_PAYMENT_ACCOUNT_UNAVAILABLE',
      });
    } finally {
      await app.close();
    }
  });
});
