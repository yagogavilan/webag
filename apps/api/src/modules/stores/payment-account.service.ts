import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { and, desc, eq, isNull, ne, gt, sql } from 'drizzle-orm';
import { MercadoPagoConfig, OAuth, User } from 'mercadopago';
import type { Principal, RequestContext } from '../../platform/auth/decorators.js';
import { StorefrontCacheService } from '../../platform/cache/storefront-cache.service.js';
import type { Env } from '../../platform/config/env.js';
import { safeErrorMessage } from '../../platform/logging/mask.js';
import { decryptSecret, encryptSecret, randomToken, sha256Hex } from '../../platform/crypto/crypto.js';
import { DRIZZLE, type Db } from '../../platform/database/database.module.js';
import { AppError, errors } from '../../platform/http/app-error.js';
import { MailService } from '../../platform/mail/mail.service.js';
import { paymentAccountChangedEmail, paymentAccountUnderReviewEmail } from '../../platform/mail/templates.js';
import { AuditService } from '../admin/index.js';
import { isUniqueViolation } from '../admin/util.js';
import { adminProfiles, users } from '../identity/db/schema.js';
import { PaymentsService, SellerCredentialsRegistry } from '../payments/index.js';
import { paymentAccounts, paymentOauthStates, stores } from './db/schema.js';
import { maskDocument, normalizeDocument } from './domain/document.js';

type Store = typeof stores.$inferSelect;

export const OAUTH_STATE_TTL_MS = 10 * 60_000;
const KEY_VERSION = 'k1';

export interface ConnectedAccount {
  providerAccountId: string;
  holderDocument: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: Date;
}

/** Autorização OAuth do provedor (WB-155). O `fake` simula; o adaptador do Mercado Pago entra com as credenciais do fundador. */
export interface PaymentOAuthProvider {
  readonly name: 'fake' | 'mercadopago' | 'none';
  /** URL de autorização. `redirect_uri` vem de configuração, nunca da requisição (SEC-045). */
  authorizationUrl(state: string, codeChallenge?: string): string;
  exchange(code: string, context: { storeId: string; storeDocument: string }, codeVerifier?: string): Promise<ConnectedAccount>;
  /** Renova os tokens antes do vencimento (DT-034). O `refresh_token` antigo deixa de valer: gravar o novo na MESMA transação. */
  refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string; expiresAt: Date }>;
}
export const PAYMENT_OAUTH_PROVIDER = Symbol('PAYMENT_OAUTH_PROVIDER');

/**
 * Provedor `fake` (WB-053 C5): o `code` escolhe o resultado.
 *   fake-ok                  conecta com titular = documento da loja
 *   fake-ok:<contaId>        idem, com um ID de conta específico (testa "1 conta = 1 loja")
 *   fake-holder:<documento>  titular com documento DIFERENTE do da loja (fica "em análise", SEC-047)
 *   fake-denied              o usuário negou a autorização
 */
@Injectable()
export class FakePaymentOAuthProvider implements PaymentOAuthProvider {
  readonly name = 'fake' as const;
  constructor(private readonly config: ConfigService<Env, true>) {}

  authorizationUrl(state: string, codeChallenge?: string): string {
    return `${this.config.get('API_PUBLIC_URL', { infer: true })}/fake-oauth/authorize?state=${encodeURIComponent(state)}${codeChallenge ? `&code_challenge=${encodeURIComponent(codeChallenge)}&code_challenge_method=S256` : ''}`;
  }

  exchange(code: string, context: { storeId: string; storeDocument: string }): Promise<ConnectedAccount> {
    if (code === 'fake-denied') throw new AppError(422, 'OAUTH_DENIED', 'Autorização negada', { detail: 'Você não autorizou a conexão. Tente de novo quando quiser.' });
    const [kind, arg] = code.split(/:(.*)/s);
    if (kind !== 'fake-ok' && kind !== 'fake-holder') throw new AppError(400, 'OAUTH_CODE_INVALID', 'Código de autorização inválido');
    return Promise.resolve({
      providerAccountId: kind === 'fake-ok' && arg ? arg : `fake-seller-${context.storeId}`,
      holderDocument: kind === 'fake-holder' && arg ? normalizeDocument(arg) : context.storeDocument,
      accessToken: `fake-access-${randomToken(12)}`,
      refreshToken: `fake-refresh-${randomToken(12)}`,
      expiresAt: new Date(Date.now() + 180 * 86_400_000),
    });
  }

  refresh(): Promise<{ accessToken: string; refreshToken: string; expiresAt: Date }> {
    return Promise.resolve({ accessToken: `fake-access-${randomToken(12)}`, refreshToken: `fake-refresh-${randomToken(12)}`, expiresAt: new Date(Date.now() + 180 * 86_400_000) });
  }
}

/**
 * OAuth do Mercado Pago (split, ADR-002 §1) com o SDK oficial. `redirect_uri` vem do ambiente, nunca da requisição
 * (SEC-045). O titular da conta vem de `GET /users/me` com o token do lojista [confirmar no sandbox: campo `identification`].
 */
@Injectable()
export class MercadoPagoOAuthProvider implements PaymentOAuthProvider {
  readonly name = 'mercadopago' as const;
  constructor(private readonly config: ConfigService<Env, true>) {}

  private creds() {
    const clientId = this.config.get('MP_CLIENT_ID', { infer: true });
    const clientSecret = this.config.get('MP_CLIENT_SECRET', { infer: true });
    const redirectUri = this.config.get('MP_OAUTH_REDIRECT_URI', { infer: true });
    const platformToken = this.config.get('MP_ACCESS_TOKEN', { infer: true });
    if (!clientId || !clientSecret || !redirectUri || !platformToken) throw new AppError(503, 'PAYMENT_PROVIDER_NOT_CONFIGURED', 'Conexão com o Mercado Pago não configurada');
    return { clientId, clientSecret, redirectUri, platformToken };
  }

  authorizationUrl(state: string, codeChallenge?: string): string {
    const { clientId, redirectUri, platformToken } = this.creds();
    const url = new OAuth(new MercadoPagoConfig({ accessToken: platformToken })).getAuthorizationURL({ options: { client_id: clientId, redirect_uri: redirectUri, state } });
    // SEC-140: o SDK 3.6 não expõe PKCE; o desafio S256 entra na URL montada por ele.
    return codeChallenge ? `${url}${url.includes('?') ? '&' : '?'}code_challenge=${encodeURIComponent(codeChallenge)}&code_challenge_method=S256` : url;
  }

  async exchange(code: string, _context?: unknown, codeVerifier?: string): Promise<ConnectedAccount> {
    const { clientId, clientSecret, redirectUri, platformToken } = this.creds();
    try {
      const tokens = await new OAuth(new MercadoPagoConfig({ accessToken: platformToken, options: { timeout: 8_000, maxRetries: 0 } })).create({ body: { client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri, ...(codeVerifier ? { code_verifier: codeVerifier } : {}) } });
      if (!tokens.access_token || !tokens.refresh_token || tokens.user_id === undefined) throw new Error('resposta de OAuth incompleta');
      const me = await new User(new MercadoPagoConfig({ accessToken: tokens.access_token, options: { timeout: 8_000, maxRetries: 1 } })).get();
      const holder = (me as { identification?: { number?: string } }).identification?.number ?? '';
      return {
        providerAccountId: String(tokens.user_id),
        holderDocument: holder,
        accessToken: tokens.access_token,
        refreshToken: tokens.refresh_token,
        expiresAt: new Date(Date.now() + (tokens.expires_in ?? 15_552_000) * 1000),
      };
    } catch (error) {
      if (error instanceof AppError) throw error;
      const status = (error as { status?: number }).status;
      if (status !== undefined && status >= 400 && status < 500) throw new AppError(400, 'OAUTH_CODE_INVALID', 'Código de autorização inválido', { detail: 'O código expirou ou já foi usado. Conecte de novo.' });
      throw new AppError(503, 'PAYMENT_PROVIDER_UNAVAILABLE', 'Mercado Pago indisponível', { detail: 'Tente conectar de novo em instantes.', retryAfterSeconds: 10 });
    }
  }

  async refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string; expiresAt: Date }> {
    const { clientId, clientSecret, platformToken } = this.creds();
    const tokens = await new OAuth(new MercadoPagoConfig({ accessToken: platformToken, options: { timeout: 8_000, maxRetries: 0 } })).refresh({ body: { client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken } });
    if (!tokens.access_token || !tokens.refresh_token) throw new Error('resposta de renovação incompleta');
    return { accessToken: tokens.access_token, refreshToken: tokens.refresh_token, expiresAt: new Date(Date.now() + (tokens.expires_in ?? 15_552_000) * 1000) };
  }
}

/** `PAYMENT_PROVIDER=none` (ADR-021): não há conta a conectar; toda chamada responde 503 sem sair da API. */
@Injectable()
export class DisabledPaymentOAuthProvider implements PaymentOAuthProvider {
  readonly name = 'none' as const;
  private unavailable(): never {
    throw new AppError(503, 'PAYMENT_PROVIDER_NOT_CONFIGURED', 'Pagamento no app desligado', { detail: 'Nesta fase não é preciso conectar conta de recebimento.' });
  }
  authorizationUrl(): string {
    return this.unavailable();
  }
  exchange(): Promise<ConnectedAccount> {
    return Promise.resolve().then(() => this.unavailable());
  }
  refresh(): Promise<{ accessToken: string; refreshToken: string; expiresAt: Date }> {
    return Promise.resolve().then(() => this.unavailable());
  }
}

/** Conta de recebimento (WB-053, SEC-045..048). */
@Injectable()
export class PaymentAccountService implements OnModuleInit {
  private readonly logger = new Logger(PaymentAccountService.name);
  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    @Inject(PAYMENT_OAUTH_PROVIDER) private readonly provider: PaymentOAuthProvider,
    private readonly config: ConfigService<Env, true>,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly payments: PaymentsService,
    private readonly sellers: SellerCredentialsRegistry,
    private readonly storefront: StorefrontCacheService,
  ) {}

  onModuleInit(): void {
    this.sellers.register((storeId, accountId) => this.credentialsFor(storeId, accountId));
  }

  /**
   * Token do lojista para cobrar/estornar/consultar (só `active`). Renova sozinho quando faltam menos de 30 dias (DT-034):
   * lock por loja e gravação do par novo na mesma transação, porque o `refresh_token` antigo morre ao renovar.
   */
  async credentialsFor(storeId: string, accountId?: string | null): Promise<{ accessToken: string; providerAccountId: string } | null> {
    // SEC-130: com `accountId` (estorno/re-consulta de pagamento antigo) vale a conta que recebeu, mesmo `disconnected`
    // (o status desconectado bloqueia só cobrança nova); a mais recente das que têm esse ID, sempre da MESMA loja.
    const where = accountId
      ? and(eq(paymentAccounts.storeId, storeId), eq(paymentAccounts.providerAccountId, accountId), eq(paymentAccounts.provider, this.provider.name))
      : and(eq(paymentAccounts.storeId, storeId), eq(paymentAccounts.status, 'active'), eq(paymentAccounts.provider, this.provider.name));
    const [row] = await this.db.select().from(paymentAccounts).where(where).orderBy(desc(paymentAccounts.connectedAt)).limit(1);
    if (!row) return null;
    if (!row.tokensEnc) return null; // SEC-162: tokens apagados pela retenção (dono excluído há mais de 120 dias)
    let tokens = this.openTokens(storeId, row.tokensEnc);
    if (row.tokensExpireAt && row.tokensExpireAt.getTime() - Date.now() < 30 * 86_400_000) {
      try {
        tokens = await this.db.transaction(async (tx) => {
          await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`payment-token-refresh:${storeId}`}))`);
          const [fresh] = await tx.select().from(paymentAccounts).where(eq(paymentAccounts.id, row.id));
          if (!fresh) return tokens;
          if (fresh.tokensExpireAt && fresh.tokensExpireAt.getTime() - Date.now() >= 30 * 86_400_000) return this.openTokens(storeId, fresh.tokensEnc); // outra instância já renovou
          const renewed = await this.provider.refresh(this.openTokens(storeId, fresh.tokensEnc).refreshToken);
          await tx.update(paymentAccounts).set({ tokensEnc: this.sealTokens(storeId, renewed), tokensExpireAt: renewed.expiresAt }).where(eq(paymentAccounts.id, row.id));
          return renewed;
        });
      } catch (error) {
        // Ainda dentro da validade: segue com o token atual e alerta. Vencido: a cobrança falha e a loja precisa reconectar.
        this.logger.error(`renovação do token da loja ${storeId} falhou: ${safeErrorMessage(error)}`);
        await this.payments.raiseAlert(null, 'payment_token_refresh_failed', { storeId }).catch(() => undefined);
        if (row.tokensExpireAt && row.tokensExpireAt.getTime() <= Date.now()) return null;
      }
    }
    return { accessToken: tokens.accessToken, providerAccountId: row.providerAccountId };
  }

  private get encKey(): string {
    return this.config.get('PAYMENT_TOKEN_ENC_KEY', { infer: true });
  }

  /** SEC-046: AES-256-GCM, AAD = loja + versão da chave. Trocar o texto entre lojas falha na decifragem. */
  sealTokens(storeId: string, tokens: { accessToken: string; refreshToken: string }): string {
    return encryptSecret(JSON.stringify(tokens), this.encKey, 'payment-oauth', `store:${storeId}:${KEY_VERSION}`);
  }

  openTokens(storeId: string, sealed: string): { accessToken: string; refreshToken: string } {
    return JSON.parse(decryptSecret(sealed, this.encKey, 'payment-oauth', `store:${storeId}:${KEY_VERSION}`)) as { accessToken: string; refreshToken: string };
  }

  /** Só 1 `state` ativo por loja: gerar um novo invalida o anterior (duplo toque, R-37b). */
  async startConnect(store: Store, principal: Principal): Promise<{ authorizationUrl: string; state: string; expiresInSeconds: number }> {
    const state = randomToken(32);
    const stateHash = sha256Hex(state);
    // SEC-140: PKCE (S256). O verifier fica cifrado no banco até o callback; sem ele um `code` injetado não troca por token.
    const pkce = this.config.get('MP_OAUTH_PKCE', { infer: true }) !== false;
    const verifier = pkce ? randomToken(32) : null;
    const challenge = verifier ? createHash('sha256').update(verifier).digest('base64url') : undefined;
    await this.db.transaction(async (tx) => {
      await tx
        .update(paymentOauthStates)
        .set({ usedAt: new Date() })
        .where(and(eq(paymentOauthStates.storeId, store.id), isNull(paymentOauthStates.usedAt)));
      await tx.insert(paymentOauthStates).values({
        stateHash,
        storeId: store.id,
        userId: principal.userId,
        sessionId: principal.sessionId,
        codeVerifierEnc: verifier ? encryptSecret(verifier, this.encKey, 'payment-oauth-pkce', `state:${stateHash}`) : null,
        expiresAt: new Date(Date.now() + OAUTH_STATE_TTL_MS),
      });
    });
    return { authorizationUrl: this.provider.authorizationUrl(state, challenge), state, expiresInSeconds: OAUTH_STATE_TTL_MS / 1000 };
  }

  /** O `state` precisa ser desta sessão E desta loja, de uso único e dentro de 10 min; senão nada é vinculado (SEC-045). */
  async completeConnect(store: Store, principal: Principal, input: { code: string; state: string }, ctx: RequestContext) {
    const invalid = () => new AppError(400, 'OAUTH_STATE_INVALID', 'Link expirado', { detail: 'Link expirado. Conecte de novo.' });
    const consumed = await this.db
      .update(paymentOauthStates)
      .set({ usedAt: new Date() })
      .where(
        and(
          eq(paymentOauthStates.stateHash, sha256Hex(input.state)),
          eq(paymentOauthStates.storeId, store.id),
          eq(paymentOauthStates.userId, principal.userId),
          eq(paymentOauthStates.sessionId, principal.sessionId),
          isNull(paymentOauthStates.usedAt),
          gt(paymentOauthStates.expiresAt, new Date()),
        ),
      )
      .returning({ id: paymentOauthStates.id, codeVerifierEnc: paymentOauthStates.codeVerifierEnc });
    if (consumed.length === 0) throw invalid();
    const verifier = consumed[0]?.codeVerifierEnc ? decryptSecret(consumed[0].codeVerifierEnc, this.encKey, 'payment-oauth-pkce', `state:${sha256Hex(input.state)}`) : undefined;

    const account = await this.provider.exchange(input.code, { storeId: store.id, storeDocument: store.documentNumber }, verifier);
    const matches = normalizeDocument(account.holderDocument) === store.documentNumber;
    try {
      await this.db.transaction(async (tx) => {
        // Reconectar substitui a conta anterior (a antiga fica `disconnected`).
        await tx.update(paymentAccounts).set({ status: 'disconnected', disconnectedAt: new Date() }).where(and(eq(paymentAccounts.storeId, store.id), ne(paymentAccounts.status, 'disconnected')));
        await tx.insert(paymentAccounts).values({
          storeId: store.id,
          provider: this.provider.name,
          providerAccountId: account.providerAccountId,
          status: matches ? 'active' : 'under_review',
          holderDocumentMasked: maskDocument(account.holderDocument),
          holderMatchesStore: matches,
          tokensEnc: this.sealTokens(store.id, account),
          tokensExpireAt: account.expiresAt,
          connectedBy: principal.userId,
        });
        await this.audit.record(tx, ctx, { action: 'store.payment_account_connect', targetType: 'store', targetId: store.id, after: { provider: this.provider.name, holderMatchesStore: matches } });
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw errors.conflict('PAYMENT_ACCOUNT_IN_USE', 'Essa conta já está em uso por outra loja', 'Essa conta já está em uso por outra loja. Fale com o suporte.');
      throw error;
    }
    await this.storefront.storeChanged(store.id); // DEC-113: a conta ativa decide se a loja é visível
    if (!matches) await this.alertTeam(store, 'payment_account_holder_mismatch');
    if (!matches) this.mail.enqueue({ to: principal.email, ...paymentAccountUnderReviewEmail() });
    return this.view(store.id);
  }

  /** Dados mascarados, só para o dono (SEC-048). Nunca devolve token nem o ID completo do titular. */
  async view(storeId: string) {
    const [row] = await this.db.select().from(paymentAccounts).where(and(eq(paymentAccounts.storeId, storeId), ne(paymentAccounts.status, 'disconnected')));
    if (!row) return { connected: false as const };
    return {
      connected: true as const,
      provider: row.provider,
      status: row.status,
      holderDocumentMasked: row.holderDocumentMasked,
      holderMatchesStore: row.holderMatchesStore,
      connectedAt: row.connectedAt.toISOString(),
    };
  }

  /** Trocar ou desconectar: senha <= 5 min (feito no controller), e-mail ao dono, auditoria e alerta ao admin (SEC-048). */
  async disconnect(store: Store, principal: Principal, ctx: RequestContext): Promise<void> {
    const changed = await this.db.transaction(async (tx) => {
      const rows = await tx
        .update(paymentAccounts)
        .set({ status: 'disconnected', disconnectedAt: new Date() })
        .where(and(eq(paymentAccounts.storeId, store.id), ne(paymentAccounts.status, 'disconnected')))
        .returning({ id: paymentAccounts.id });
      if (rows.length === 0) return false;
      await this.audit.record(tx, ctx, { action: 'store.payment_account_disconnect', targetType: 'store', targetId: store.id });
      return true;
    });
    if (!changed) throw errors.notFound('Nenhuma conta conectada.');
    await this.storefront.storeChanged(store.id); // DEC-113: sem conta de recebimento a loja sai da vitrine em até 5 s
    this.mail.enqueue({ to: principal.email, ...paymentAccountChangedEmail() });
    await this.alertTeam(store, 'payment_account_changed');
  }

  /** WB-103 C7: o admin libera (ou mantém bloqueada) uma conta "em análise" por titular divergente. */
  async release(storeId: string, adminUserId: string, reason: string, ctx: RequestContext): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [row] = await tx.select().from(paymentAccounts).where(and(eq(paymentAccounts.storeId, storeId), eq(paymentAccounts.status, 'under_review'))).for('update');
      if (!row) throw errors.conflict('NO_ACCOUNT_UNDER_REVIEW', 'Não há conta em análise');
      await tx.update(paymentAccounts).set({ status: 'active', releasedBy: adminUserId, releaseReason: reason }).where(eq(paymentAccounts.id, row.id));
      await this.audit.record(tx, ctx, { action: 'store.payment_account_release', targetType: 'store', targetId: storeId, reason, after: { holderDocumentMasked: row.holderDocumentMasked } });
    });
    await this.storefront.storeChanged(storeId);
  }

  /** SEC-047/048: alerta para financeiro/super admin (painel de alertas) e e-mail aos super admins, em até 1 min. */
  private async alertTeam(store: Store, kind: string): Promise<void> {
    await this.payments.raiseAlert(null, kind, { storeId: store.id }).catch(() => undefined);
    const rows = await this.db
      .select({ email: users.email })
      .from(adminProfiles)
      .innerJoin(users, eq(users.id, adminProfiles.userId))
      .where(and(eq(adminProfiles.profile, 'super_admin'), eq(adminProfiles.active, true)));
    for (const row of rows) this.mail.enqueue({ to: row.email, ...paymentAccountChangedEmail(store.name ?? store.id, true) });
  }
}
