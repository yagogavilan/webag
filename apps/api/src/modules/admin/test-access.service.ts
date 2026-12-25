import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, or, sql } from 'drizzle-orm';
import type { RequestContext } from '../../platform/auth/decorators.js';
import { DRIZZLE, type Db, type DbOrTx } from '../../platform/database/database.module.js';
import { AppError, errors } from '../../platform/http/app-error.js';
import { maskEmail, maskPhone } from '../../platform/http/pii-mask.js';
import { decodeCursor, encodeCursor, parseLimit, timestampCursorBefore, timestampOrderDesc } from '../../platform/http/pagination.js';
import { normalizeEmailAlias } from '../../platform/identifiers/email.js';
import { users } from '../identity/db/schema.js';
import { AuditService } from './audit.service.js';
import { testGuests } from './db/schema.js';
import { CLOSED_TEST_FLAG } from './feature-flags.definitions.js';
import { FeatureFlagsService } from './feature-flags.service.js';

export interface TestGuestInput {
  name?: string | undefined;
  email: string;
  /** Só anotação para o admin: não dá acesso (SEC-241). */
  phone?: string | undefined;
}

export const notInvited = (): AppError => errors.forbidden('NOT_INVITED', 'O Webag está em teste fechado. Peça um convite à equipe da Webag.');

/**
 * SEC-234 / DEC-159 / SEC-241 / DEC-164: teste fechado. Com a flag `teste_fechado` ligada, só quem está na lista de convidados cria conta e faz
 * pedido. Regras:
 * 1. O convite é um E-MAIL. O celular é só anotação (não há SMS para provar a posse) e não abre conta nem pedido.
 * 2. Comparação por `normalizeEmailAlias`: ignora maiúsculas e o apelido `+x`; em gmail.com/googlemail.com ignora também os pontos. Só a CHAVE é
 *    normalizada: a conta fica com o endereço digitado e o código de confirmação vai para ele.
 * 3. Criar conta exige uma linha livre com essa chave; a linha só é RESERVADA para a conta com o e-mail CONFIRMADO; o pedido confere de novo o
 *    vínculo (chave do e-mail confirmado atual = chave da linha); trocar o e-mail solta a linha.
 * Uma linha vale para uma conta só (a primeira que confirmar).
 */
@Injectable()
export class TestAccessService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly audit: AuditService,
    private readonly flags: FeatureFlagsService,
  ) {}

  closed(): Promise<boolean> {
    return this.flags.isEnabled(CLOSED_TEST_FLAG);
  }

  /** Existe convite para este e-mail que ninguém usou (ou que já é desta conta)? Não reserva nada. */
  private async hasOpenLine(exec: DbOrTx, key: string, userId: string | null): Promise<boolean> {
    const free = userId ? or(isNull(testGuests.claimedByUserId), eq(testGuests.claimedByUserId, userId)) : isNull(testGuests.claimedByUserId);
    const [row] = await exec.select({ id: testGuests.id }).from(testGuests).where(and(eq(testGuests.emailKey, key), free)).limit(1);
    return row !== undefined;
  }

  /** Na transação que cria a conta. `closed` vem de fora (lido antes de abrir a transação, para não segurar uma segunda conexão do pool). */
  async assertCanSignup(tx: DbOrTx, closed: boolean, email: string): Promise<void> {
    if (!closed) return;
    const key = normalizeEmailAlias(email);
    if (!key || !(await this.hasOpenLine(tx, key, null))) throw notInvited();
  }

  /**
   * Reserva o convite para a conta. SÓ chame com o e-mail CONFIRMADO da conta. Atômico e repetível (a mesma conta reivindica de novo sem efeito);
   * `false` se não há convite para o e-mail ou se outra conta já o usou.
   */
  async claimVerified(exec: DbOrTx, userId: string, verifiedEmail: string): Promise<boolean> {
    const key = normalizeEmailAlias(verifiedEmail);
    if (!key) return false;
    const rows = await exec
      .update(testGuests)
      .set({ claimedByUserId: userId, claimedAt: sql`coalesce(${testGuests.claimedAt}, now())` })
      .where(and(eq(testGuests.emailKey, key), or(isNull(testGuests.claimedByUserId), eq(testGuests.claimedByUserId, userId))))
      .returning({ id: testGuests.id });
    return rows.length > 0;
  }

  /** Na transação que troca o e-mail da conta: o convite ficou preso ao endereço antigo, volta a ficar livre. */
  async release(tx: DbOrTx, userId: string): Promise<void> {
    await tx.update(testGuests).set({ claimedByUserId: null, claimedAt: null }).where(eq(testGuests.claimedByUserId, userId));
  }

  /** Antes de criar um pedido: o e-mail CONFIRMADO desta conta tem de ser o do convite (vale também para conta anterior ao fechamento). */
  async assertCanOrder(userId: string): Promise<void> {
    if (!(await this.closed())) return;
    const [user] = await this.db.select({ email: users.email, verifiedAt: users.emailVerifiedAt }).from(users).where(eq(users.id, userId));
    const key = user ? normalizeEmailAlias(user.email) : null;
    if (!user || !key) throw notInvited();
    if (user.verifiedAt) {
      if (await this.claimVerified(this.db, userId, user.email)) return;
      throw notInvited();
    }
    // Convidado que ainda não confirmou: a resposta certa é "confirme o e-mail", não "peça um convite".
    if (await this.hasOpenLine(this.db, key, userId)) throw errors.unprocessable('EMAIL_UNVERIFIED', 'Confirme seu e-mail', { detail: 'Falta confirmar seu e-mail para fazer o pedido.' });
    throw notInvited();
  }

  private present(row: typeof testGuests.$inferSelect) {
    return { id: row.id, name: row.name, email: row.email, phone: row.phone, claimedByUserId: row.claimedByUserId, claimedAt: row.claimedAt?.toISOString() ?? null, createdAt: row.createdAt.toISOString() };
  }

  async list(query: { cursor?: string | undefined; limit?: string | undefined }) {
    const limit = parseLimit(query.limit);
    const cursor = decodeCursor<{ at: string; id: string }>(query.cursor);
    const rows = await this.db
      .select()
      .from(testGuests)
      .where(timestampCursorBefore(testGuests.createdAt, testGuests.id, cursor))
      .orderBy(...timestampOrderDesc(testGuests.createdAt, testGuests.id))
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return { data: page.map((r) => this.present(r)), nextCursor: rows.length > limit && last ? encodeCursor({ at: last.createdAt.toISOString(), id: last.id }) : null };
  }

  async add(input: TestGuestInput, ctx: RequestContext) {
    const email = input.email;
    const phone = input.phone ?? null;
    const row = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(testGuests)
        .values({ name: input.name ?? null, email, emailKey: normalizeEmailAlias(email), phone, createdBy: ctx.principal?.userId ?? null })
        .onConflictDoNothing()
        .returning();
      if (!created) throw errors.conflict('GUEST_ALREADY_INVITED', 'Convidado já está na lista', 'Esse e-mail ou telefone já está na lista de convidados.');
      // A trilha é append-only: só o contato mascarado.
      await this.audit.record(tx, ctx, { action: 'test_guest.add', targetType: 'test_guest', targetId: created.id, after: { email: maskEmail(email), phone: phone ? maskPhone(phone) : null } });
      return created;
    });
    return this.present(row);
  }

  /** Tirar da lista também tira o acesso a novos pedidos da conta que usava a linha. */
  async remove(id: string, ctx: RequestContext): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [gone] = await tx.delete(testGuests).where(eq(testGuests.id, id)).returning();
      if (!gone) throw errors.notFound('Convidado não encontrado.');
      await this.audit.record(tx, ctx, { action: 'test_guest.remove', targetType: 'test_guest', targetId: id, before: { claimedByUserId: gone.claimedByUserId } });
    });
  }
}
