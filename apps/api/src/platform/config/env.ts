import { z } from 'zod';
import { parseTrustProxy } from '../http/client-ip.js';
import { DEFAULT_DOWNLOAD_PREFIXES, downloadPrefixError } from './download-links.js';

/** Valores de desenvolvimento (infra/env.example). Em produção o boot falha se algum deles for usado (SEC-080). */
export const DEV_JWT_ACCESS_SECRET = 'dev-only-insecure-change-me-0123456789abcdef';
export const DEV_AUTH_HMAC_KEY = 'dev-only-insecure-hmac-key-0123456789abcdef-change-me';
export const DEV_FAKE_WEBHOOK_SECRET = 'dev-only-fake-webhook-secret';
export const DEV_CODE_HMAC_KEY = 'dev-only-insecure-code-hmac-key-0123456789abcdef-change-me';
export const DEV_RECOVERY_HMAC_KEY = 'dev-only-insecure-recovery-hmac-key-0123456789abcdef-change-me';
/** 32 bytes em base64 (só desenvolvimento): cifra dos tokens OAuth do provedor (SEC-046). */
export const DEV_PAYMENT_TOKEN_ENC_KEY = Buffer.alloc(32, 9).toString('base64');
/** v1.1 R2 (ADR-019 D6): chave do HMAC do antifraude de cupom. Só desenvolvimento; em produção o boot recusa. */
export const DEV_COUPON_FRAUD_HMAC_KEY = 'dev-only-insecure-coupon-fraud-hmac-key-0123456789abcdef';
export const DEV_MFA_ENC_KEY = 'dev-only-insecure-mfa-key-0123456789abcdef-change-me';

const csv = z
  .string()
  .default('')
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0),
  );

const optionalBool = z
  .enum(['true', 'false'])
  .optional()
  .transform((value) => (value === undefined ? undefined : value === 'true'));

/**
 * Variáveis de ambiente da API, validadas no boot (skill padroes-backend).
 * A aplicação não sobe com env inválida. Novas variáveis entram aqui junto com o módulo que as usa.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    /**
     * DT-038 (DEC-032a): `staging` roda com NODE_ENV=production (mesma imagem) mas aceita pagamento `fake`, credencial `TEST-`
     * do Mercado Pago e geocodificador `fake`. Produção (sem APP_ENV ou APP_ENV=production) recusa os três.
     */
    APP_ENV: z.enum(['development', 'test', 'staging', 'production']).optional(),
    /** DT-039 (DEC-032b): sem DSN o Sentry fica desligado. */
    SENTRY_DSN: z.preprocess((v) => (v === '' ? undefined : v), z.url().optional()),
    SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).default(0),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z
      .enum(['silent', 'fatal', 'error', 'warn', 'info', 'debug', 'trace'])
      .default('info'),
    /** Push (ADR-004): `expo` envia pelo Expo Push Service; `log` só registra (padrão: dev, teste e ambiente sem credencial). */
    PUSH_PROVIDER: z.enum(['log', 'expo']).default('log'),
    /** Token de acesso do Expo ("enhanced push security"); opcional. */
    EXPO_ACCESS_TOKEN: z.string().optional(),
    CORS_ORIGINS: csv,
    /**
     * SEC-236 / SEC-242: PREFIXOS de URL aceitos no link da tela "Atualize o app" (separados por vírgula). O nome ficou de quando era lista de
     * hosts. Padrão: a página e o teste interno da Play do pacote da Webag; o link do TestFlight e o da App Store entram quando existirem.
     */
    APP_DOWNLOAD_HOSTS: z.preprocess(
      (v) => (v === '' ? undefined : v),
      z
        .string()
        .default(DEFAULT_DOWNLOAD_PREFIXES)
        .transform((value, ctx) => {
          const prefixes = value.split(',').map((p) => p.trim()).filter((p) => p.length > 0);
          for (const prefix of prefixes) {
            const error = downloadPrefixError(prefix);
            if (error) ctx.addIssue({ code: 'custom', message: `prefixo "${prefix}": ${error}` });
          }
          return prefixes;
        }),
    ),
    /**
     * Proxies confiáveis na frente da API: número de saltos (nginx = 1; 0 = IP do socket) OU lista de IP/CIDR
     * ("127.0.0.1,10.0.0.0/8"), preferível porque só quem está na lista pode declarar o IP (SEC-114). Em produção NÃO tem
     * padrão: sem ele todo `req.ip` vira o IP do proxy e o limite por conta+IP passa a valer para o mundo inteiro
     * (review I8). Fora de produção, o padrão é 0.
     */
    TRUST_PROXY: z
      .string()
      .optional()
      .transform((raw, ctx) => {
        const parsed = parseTrustProxy(raw);
        if (parsed.error) ctx.addIssue({ code: 'custom', message: parsed.error });
        return parsed.value;
      }),
    /** SEC-114: segredo que o BFF do painel manda com `X-Webag-Client-IP`. Sem ele, o IP vindo do BFF é ignorado. */
    BFF_SHARED_SECRET: z.string().min(32).optional(),
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    /** Desempenho (docs/qa/performance): conexões do pool por processo. (instâncias da API + worker) x DB_POOL_MAX precisa caber em `max_connections` do PostgreSQL com folga. */
    DB_POOL_MAX: z.coerce.number().int().min(2).max(100).default(10),
    /** Teto de uma consulta (ms): protege o pool de uma consulta fora de controle. 0 = sem teto. Relatórios longos devem rodar em job, não na requisição. */
    DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(0).max(600_000).default(30_000),
    /**
     * Fecha a conexão de quem abriu transação e esqueceu (ms). 0 = desligado. O servidor MATA a conexão (SQLSTATE 25P03) e o pool só a descarta
     * (`database.module.ts` trata o erro: nunca derruba o processo). Nenhum código deve esperar rede com transação aberta (trabalho longo usa
     * `SessionLockService`, fora de transação). Padrão 60 s: o dobro do `statement_timeout` e acima da maior chamada ao Mercado Pago
     * (8 s x 3 tentativas = 24 s), como margem de segurança; é rede de proteção, não parte do desenho. Em produção o boot RECUSA valor entre 1 e 14999 (SEC-204).
     */
    DB_IDLE_IN_TRANSACTION_TIMEOUT_MS: z.coerce.number().int().min(0).max(600_000).default(60_000),
    /**
     * Cache em memória (por processo) do catálogo de lojas visíveis da descoberta e das seções "ofertas"/"mais vendidos" da home.
     * É o que impede cada posição diferente do cliente de refazer a consulta pesada. 0 = desligado (os testes e2e usam 0, pois criam dados e
     * leem em seguida). A staleness máxima de uma loja nova/alterada na home é este TTL somado aos 30 s do cache da posição.
     */
    FEED_DIRECTORY_TTL_SECONDS: z.coerce.number().int().min(0).max(300).default(15),
    /** Cache em memória (por processo) da vitrine da loja e das páginas de loja/produto (parte que não depende da posição). 0 = desligado (e2e). */
    BROWSE_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).max(120).default(10),
    HOME_SECTIONS_TTL_SECONDS: z.coerce.number().int().min(0).max(600).default(60),
    /** Log de acesso (pino-http): `slow` = só erro (4xx/5xx) e requisição lenta; `all` = toda requisição (comportamento anterior, ~10% da CPU da API em carga). */
    HTTP_ACCESS_LOG: z.enum(['slow', 'all']).default('slow'),
    HTTP_SLOW_MS: z.coerce.number().int().min(1).max(60_000).default(500),
    /** Resumo de latência por rota no log (a cada N s, sem dado pessoal). 0 = desligado. */
    LATENCY_LOG_INTERVAL_SECONDS: z.coerce.number().int().min(0).max(3600).default(60),
    REDIS_URL: z.url({ protocol: /^rediss?$/ }),
    /** Caminho do contrato OpenAPI servido em /docs. Padrão: procura docs/arquitetura/api/openapi.yaml subindo a partir do cwd. */
    OPENAPI_SPEC_PATH: z.string().optional(),
    /** /docs ligado por padrão fora de produção. */
    API_DOCS_ENABLED: optionalBool,

    // --- Autenticação (ADR-003, SEC-010/011) ---
    JWT_ACCESS_SECRET: z.string().min(32).default(DEV_JWT_ACCESS_SECRET),
    JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    /** HMAC da derivação do refresh token (ADR-009 #1). Cada finalidade tem a sua chave (review I10). */
    AUTH_HMAC_KEY: z.string().min(32).default(DEV_AUTH_HMAC_KEY),
    /** HMAC dos códigos de 6 dígitos enviados por e-mail (SEC-002). */
    CODE_HMAC_KEY: z.string().min(32).default(DEV_CODE_HMAC_KEY),
    /** HMAC dos códigos de recuperação do TOTP (SEC-092). */
    RECOVERY_HMAC_KEY: z.string().min(32).default(DEV_RECOVERY_HMAC_KEY),
    /**
     * v1.1 R2 (ADR-019 D6, WB-344, Q10): HMAC-SHA256 dos identificadores do antifraude de cupom (conta, aparelho, endereço, documento). Dedicada (diferente de todas as outras e de
     * staging), 32 ou mais bytes. `_PREVIOUS` é opcional e só existe durante a rotação: a escrita usa a atual, a leitura confere as duas (12 meses).
     */
    COUPON_FRAUD_HMAC_KEY: z.string().min(32).default(DEV_COUPON_FRAUD_HMAC_KEY),
    COUPON_FRAUD_HMAC_KEY_PREVIOUS: z.preprocess((v) => (v === '' ? undefined : v), z.string().min(32).optional()),
    /** Chave própria da cifra do segredo TOTP (AES-256-GCM, SEC-090). Separada da AUTH_HMAC_KEY e guardada fora do banco e dos backups dele. */
    MFA_ENC_KEY: z.string().min(32).default(DEV_MFA_ENC_KEY),
    REFRESH_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    REFRESH_ABSOLUTE_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(90),
    /** Janela em que o reuso do refresh devolve o mesmo par (retry em 3G, SEC-011). */
    REFRESH_REUSE_WINDOW_SECONDS: z.coerce.number().int().min(0).max(120).default(30),
    /** URL pública da API (base do `redirect_uri` do OAuth de pagamentos; vem de configuração, SEC-045). */
    API_PUBLIC_URL: z.url().default('http://localhost:3000'),
    /** Prefixo de links enviados por e-mail (convite de admin, etc.). */
    ADMIN_WEB_URL: z.url().default('http://localhost:3001'),
    /** Prefixo dos links do LOJISTA em e-mail (convite de funcionário, aviso de pedido novo B2). Host próprio do painel do lojista (A-01, ADR-016): `/lojista` responde 404 no host do admin. */
    LOJISTA_WEB_URL: z.url().default('http://localhost:3001'),
    /** Base das páginas públicas da web (ex.: `/pagar/cartao`, B.2). */
    WEB_PUBLIC_URL: z.url().default('http://localhost:3001'),
    /** Chave PÚBLICA do Mercado Pago (MP.js/Bricks na página segura de cartão); não é segredo. Sem ela o provedor `fake` não precisa. */
    MP_PUBLIC_KEY: z.string().optional(),

    // --- E-mail (Mailpit no dev) ---
    SMTP_HOST: z.string().default('localhost'),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(1025),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    SMTP_FROM: z.string().default('Webag <nao-responda@webag.local>'),

    // --- Pagamentos (ADR-002; ADR-021: `none` = sem provedor, só o modo direto à loja, sem nenhuma credencial) ---
    PAYMENT_PROVIDER: z.enum(['fake', 'mercadopago', 'none']).default('fake'),
    FAKE_PAYMENT_WEBHOOK_SECRET: z.string().min(16).default(DEV_FAKE_WEBHOOK_SECRET),
    MP_ACCESS_TOKEN: z.string().optional(),
    MP_WEBHOOK_SECRET: z.string().optional(),
    /** App do Mercado Pago (painel de desenvolvedores): `client_id` e `client_secret` do OAuth do split (WB-155). */
    MP_CLIENT_ID: z.string().optional(),
    MP_CLIENT_SECRET: z.string().optional(),
    /** URL cadastrada no app do MP para o retorno do OAuth; a página que a recebe repassa `code` e `state` à API. */
    MP_OAUTH_REDIRECT_URI: z.url().optional(),
    /** `true` se o provedor exigir o CPF do pagador no PIX [confirmar no sandbox]. */
    MP_PAYER_DOCUMENT_REQUIRED: optionalBool,
    /** PKCE (S256) no OAuth do Mercado Pago (SEC-140). Ligado por padrão; `false` só se o painel do MP recusar os parâmetros. */
    MP_OAUTH_PKCE: optionalBool,
    PAYMENT_TOKEN_ENC_KEY: z.string().default(DEV_PAYMENT_TOKEN_ENC_KEY),

    // --- Armazenamento S3 (ADR-005): RustFS no dev, R2/S3 em produção. `memory` só para testes. ---
    STORAGE_DRIVER: z.enum(['s3', 'memory']).default('s3'),
    S3_ENDPOINT: z.string().default('http://localhost:9000'),
    /**
     * BUG-051 (DEC-168): endereço pelo qual a API grava, lê e apaga (rede interna do compose, ex.: http://storage:9000). O público
     * (`S3_ENDPOINT`) recusa PUT e DELETE e só serve aos links assinados. VAZIO = usa `S3_ENDPOINT` (R2/S3).
     */
    S3_INTERNAL_ENDPOINT: z.preprocess((v) => (v === '' ? undefined : v), z.url().optional()),
    /** Perfis do compose de produção, repassados pelo compose só para o boot conferir o armazenamento (`storage-local`). */
    COMPOSE_PROFILES: z.string().optional(),
    S3_REGION: z.string().default('us-east-1'),
    S3_ACCESS_KEY: z.string().default('webag-dev'),
    S3_SECRET_KEY: z.string().default('webag-dev-secret-only'),
    S3_BUCKET_PUBLIC: z.string().default('webag-public'),
    S3_BUCKET_PRIVATE: z.string().default('webag-private'),
    S3_PUBLIC_URL: z.string().default('http://localhost:9000/webag-public'),
    S3_FORCE_PATH_STYLE: optionalBool,

    // --- Geocodificação de CEP (ADR-008) ---
    GEOCODING_PROVIDER: z.enum(['fake', 'http']).default('fake'),
    /**
     * SEC-169: geocodificador (CEP -> coordenada) compatível com a busca do Nominatim (`GET <url>?street=&city=&state=&country=&format=json&limit=1`),
     * próprio ou de um provedor com contrato. VAZIO = desligado (padrão): o servidor valida só CEP, município e UF, e o endereço fica com
     * `pinVerified=false`. Nunca aponte para o Nominatim público: a política dele proíbe o volume de endereços de clientes.
     */
    GEOCODER_URL: z.preprocess((v) => (v === '' ? undefined : v), z.url().optional()),
    /**
     * SEC-221: a API não emite cookies (quem emite é o BFF do web), mas o arquivo de ambiente costuma ser compartilhado. Existe só para o
     * boot recusar, em produção, qualquer valor diferente de "true" (false, 0, vazio...). Sem o valor, não há o que recusar.
     */
    COOKIE_SECURE: z.string().optional(),
    /** Chave do provedor, enviada como `key=` na consulta (estilo LocationIQ). Vazio = sem chave. */
    GEOCODER_API_KEY: z.preprocess((v) => (v === '' ? undefined : v), z.string().min(8).optional()),
  })
  .superRefine((env, ctx) => {
    // WB-160 C3: Mercado Pago ativo sem as chaves derruba o boot em QUALQUER ambiente (não no meio do pedido).
    if (env.PAYMENT_PROVIDER === 'mercadopago') {
      const required: [string, unknown][] = [
        ['MP_ACCESS_TOKEN', env.MP_ACCESS_TOKEN],
        ['MP_WEBHOOK_SECRET', env.MP_WEBHOOK_SECRET],
        ['MP_CLIENT_ID', env.MP_CLIENT_ID],
        ['MP_CLIENT_SECRET', env.MP_CLIENT_SECRET],
        ['MP_OAUTH_REDIRECT_URI', env.MP_OAUTH_REDIRECT_URI],
      ];
      for (const [name, value] of required) if (!value) ctx.addIssue({ code: 'custom', path: [name], message: 'obrigatório com PAYMENT_PROVIDER=mercadopago (ver apps/api/README.md, seção Mercado Pago)' });
    }
    if (env.NODE_ENV !== 'production') return;
    // SEC-080 / SEC-036: configuração insegura em produção derruba o boot. Nunca imprime valores.
    const fail = (path: string, message: string): void => {
      ctx.addIssue({ code: 'custom', path: [path], message });
    };
    if (env.JWT_ACCESS_SECRET === DEV_JWT_ACCESS_SECRET)
      fail('JWT_ACCESS_SECRET', 'valor de desenvolvimento não é aceito em produção');
    if (env.AUTH_HMAC_KEY === DEV_AUTH_HMAC_KEY)
      fail('AUTH_HMAC_KEY', 'valor de desenvolvimento não é aceito em produção');
    if (env.CODE_HMAC_KEY === DEV_CODE_HMAC_KEY) fail('CODE_HMAC_KEY', 'valor de desenvolvimento não é aceito em produção');
    if (env.RECOVERY_HMAC_KEY === DEV_RECOVERY_HMAC_KEY) fail('RECOVERY_HMAC_KEY', 'valor de desenvolvimento não é aceito em produção');
    if (env.COUPON_FRAUD_HMAC_KEY === DEV_COUPON_FRAUD_HMAC_KEY) fail('COUPON_FRAUD_HMAC_KEY', 'valor de desenvolvimento não é aceito em produção');
    if (env.COUPON_FRAUD_HMAC_KEY_PREVIOUS !== undefined && env.COUPON_FRAUD_HMAC_KEY_PREVIOUS === env.COUPON_FRAUD_HMAC_KEY) fail('COUPON_FRAUD_HMAC_KEY_PREVIOUS', 'precisa ser diferente da chave atual (rotação)');
    if (env.MFA_ENC_KEY === DEV_MFA_ENC_KEY)
      fail('MFA_ENC_KEY', 'valor de desenvolvimento não é aceito em produção');
    // Um vazamento não pode servir para outra finalidade (SEC-090, review I10): todas as chaves são distintas.
    const keys: [string, string][] = [
      ['JWT_ACCESS_SECRET', env.JWT_ACCESS_SECRET],
      ['AUTH_HMAC_KEY', env.AUTH_HMAC_KEY],
      ['CODE_HMAC_KEY', env.CODE_HMAC_KEY],
      ['RECOVERY_HMAC_KEY', env.RECOVERY_HMAC_KEY],
      ['MFA_ENC_KEY', env.MFA_ENC_KEY],
      ['COUPON_FRAUD_HMAC_KEY', env.COUPON_FRAUD_HMAC_KEY],
    ];
    for (const [i, [name, value]] of keys.entries()) {
      const other = keys.slice(0, i).find(([, v]) => v === value);
      if (other) fail(name, `precisa ser diferente de ${other[0]} (uma chave por finalidade)`);
    }
    // SEC-204: abaixo de 15 s o servidor pode matar a conexão do refresh OAuth (transação aberta durante a chamada de 8 s ao Mercado Pago) DEPOIS de o MP girar o token e
    // ANTES da gravação do par novo: a loja perde a conta de recebimento. 0 (desligado) segue aceito; o valor de dev/teste é livre (o e2e usa 1 s).
    if (env.DB_IDLE_IN_TRANSACTION_TIMEOUT_MS > 0 && env.DB_IDLE_IN_TRANSACTION_TIMEOUT_MS < 15_000)
      fail('DB_IDLE_IN_TRANSACTION_TIMEOUT_MS', 'em produção use 0 (desligado) ou, no mínimo, 15000 (o refresh OAuth mantém transação aberta durante a chamada ao Mercado Pago)');
    // SEC-221: o web só liga Secure/`__Host-` com o texto exato "true"; falha aberta por variável copiada do ambiente local.
    if (env.COOKIE_SECURE !== undefined && env.COOKIE_SECURE !== 'true') fail('COOKIE_SECURE', 'em produção não pode ser diferente de "true" (cookies de sessão perderiam Secure); remova a variável');
    if (env.TRUST_PROXY === undefined)
      fail('TRUST_PROXY', 'obrigatório em produção (nginx na frente = 1; sem proxy = 0). Sem ele o IP do cliente é perdido');
    // SEC-129: sem o segredo do BFF, todos os usuários do painel web compartilham o IP do BFF (limites por IP viram globais).
    if (!env.BFF_SHARED_SECRET) fail('BFF_SHARED_SECRET', 'obrigatório em produção (o painel web declara o IP do cliente com ele; mínimo 32 caracteres)');
    else if (keys.some(([, value]) => value === env.BFF_SHARED_SECRET)) fail('BFF_SHARED_SECRET', 'precisa ser diferente das demais chaves (uma chave por finalidade)');
    if (env.CORS_ORIGINS.length === 0 || env.CORS_ORIGINS.includes('*'))
      fail('CORS_ORIGINS', 'em produção precisa listar origens exatas (sem vazio nem "*")');
    if (env.API_DOCS_ENABLED === true) fail('API_DOCS_ENABLED', '/docs não pode ficar ligado em produção');
    // SEC-172: link de exportação, página de cartão e e-mails levam token na URL; em produção, só https e nunca localhost (a variável
    // esquecida derruba o boot em vez de gerar link sem TLS).
    for (const [name, value] of [['API_PUBLIC_URL', env.API_PUBLIC_URL], ['WEB_PUBLIC_URL', env.WEB_PUBLIC_URL], ['ADMIN_WEB_URL', env.ADMIN_WEB_URL], ['LOJISTA_WEB_URL', env.LOJISTA_WEB_URL]] as const) {
      const url = new URL(value);
      if (url.protocol !== 'https:' || ['localhost', '127.0.0.1', '::1', '[::1]'].includes(url.hostname)) fail(name, 'em produção precisa ser uma URL https pública (não localhost)');
    }
    // SEC-203: 0 = "sem teto"; um valor copiado de outro ambiente por engano deixaria consulta sem limite e travaria o pool.
    if (env.DB_STATEMENT_TIMEOUT_MS === 0) fail('DB_STATEMENT_TIMEOUT_MS', 'em produção precisa ser maior que 0 (consulta sem teto prende o pool)');
    const staging = env.APP_ENV === 'staging';
    if (env.PAYMENT_PROVIDER === 'fake' && !staging)
      fail('PAYMENT_PROVIDER', 'o provedor fake não sobe em produção (só com APP_ENV=staging)');
    if (env.PAYMENT_PROVIDER === 'mercadopago') {
      if (!env.MP_WEBHOOK_SECRET) fail('MP_WEBHOOK_SECRET', 'obrigatório com Mercado Pago ativo');
      if (!env.MP_ACCESS_TOKEN) fail('MP_ACCESS_TOKEN', 'obrigatório com Mercado Pago ativo');
      if (env.MP_ACCESS_TOKEN?.startsWith('TEST-') && !staging)
        fail('MP_ACCESS_TOKEN', 'credencial de teste não é aceita em produção (só com APP_ENV=staging)');
    }
    if (env.PAYMENT_TOKEN_ENC_KEY === DEV_PAYMENT_TOKEN_ENC_KEY || Buffer.from(env.PAYMENT_TOKEN_ENC_KEY, 'base64').length !== 32)
      fail('PAYMENT_TOKEN_ENC_KEY', 'obrigatória em produção, diferente da de desenvolvimento: 32 bytes em base64');
    if (env.STORAGE_DRIVER === 'memory') fail('STORAGE_DRIVER', 'o armazenamento em memória não sobe em produção');
    // Revisão v1.2 §9.7-2 (BUG-051): com o armazenamento do próprio servidor, o endereço público recusa PUT e DELETE (DEC-168). Sem o
    // endereço interno, a falha só apareceria no primeiro envio de foto ou na exclusão de arquivo de uma conta.
    const localStorage = (env.COMPOSE_PROFILES ?? '').split(',').some((profile) => profile.trim() === 'storage-local');
    if (env.STORAGE_DRIVER === 's3' && localStorage && !env.S3_INTERNAL_ENDPOINT)
      fail('S3_INTERNAL_ENDPOINT', 'obrigatório com COMPOSE_PROFILES=storage-local (use http://storage:9000); com R2/S3, apague COMPOSE_PROFILES no .env');
    if (env.S3_ACCESS_KEY === 'webag-dev' || env.S3_SECRET_KEY === 'webag-dev-secret-only')
      fail('S3_SECRET_KEY', 'credencial de desenvolvimento não é aceita em produção');
    if (env.GEOCODER_URL) {
      const geocoder = new URL(env.GEOCODER_URL);
      if (geocoder.protocol !== 'https:') fail('GEOCODER_URL', 'em produção precisa ser https (a chave vai na consulta)');
      if (/(^|\.)openstreetmap\.org$/i.test(geocoder.hostname)) fail('GEOCODER_URL', 'o Nominatim público é proibido para endereços de clientes (política de uso do OSM); use um geocodificador próprio ou com contrato');
    }
    if (env.GEOCODING_PROVIDER === 'fake' && !staging) fail('GEOCODING_PROVIDER', 'o geocodificador fake não sobe em produção (só com APP_ENV=staging)');
  });

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    // Lista só os nomes e motivos; nunca imprime valores (podem ser segredos).
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(raiz)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Configuração de ambiente inválida:\n${issues}`);
  }
  return result.data;
}
