import { Inject, Injectable } from '@nestjs/common';
import { and, eq, isNull, or, type SQL } from 'drizzle-orm';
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
  email?: string | undefined;
  phone?: string | undefined;
}

export const notInvited = (): AppError => errors.forbidden('NOT_INVITED', 'O Webag está em teste fechado. Peça um convite à equipe da Webag.');

/**
 * SEC-234 / DEC-159: teste fechado. Com a flag `teste_fechado` ligada, só quem está na lista de convidados cria conta e faz pedido. Uma linha da
 * lista vale para uma conta só (a primeira que a usa), então `+tag` e pontos do Gmail não geram uma segunda conta.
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

  /** Reivindica as linhas livres que batem com o e-mail (normalizado) ou o telefone; devolve quantas. Atômico (UPDATE condicional). */
  private async claim(exec: DbOrTx, userId: string, email: string | null, phone: string | null): Promise<number> {
    const matches: SQL[] = [];
    const key = email ? normalizeEmailAlias(email) : null;
    if (key) matches.push(eq(testGuests.emailKey, key));
    if (phone) matches.push(eq(testGuests.phone, phone));
    if (matches.length === 0) return 0;
    const rows = await exec
      .update(testGuests)
      .set({ claimedByUserId: userId, claimedAt: new Date() })
      .where(and(isNull(testGuests.claimedByUserId), or(...matches)))
      .returning({ id: testGuests.id });
    return rows.length;
  }

  /** Na transação que cria a conta. `closed` vem de fora (lido antes de abrir a transação, para não segurar uma segunda conexão do pool). */
  async claimAtSignup(tx: DbOrTx, closed: boolean, user: { id: string; email: string; phone: string | null }): Promise<void> {
    const claimed = await this.claim(tx, user.id, user.email, user.phone);
    if (closed && claimed === 0) throw notInvited();
  }

  /** Antes de criar um pedido. Conta que já existia antes do fechamento entra se o e-mail confirmado ou o telefone estiver livre na lista. */
  async assertCanOrder(userId: string): Promise<void> {
    if (!(await this.closed())) return;
    const [mine] = await this.db.select({ id: testGuests.id }).from(testGuests).where(eq(testGuests.claimedByUserId, userId)).limit(1);
    if (mine) return;
    const [user] = await this.db.select({ email: users.email, phone: users.phone, verifiedAt: users.emailVerifiedAt }).from(users).where(eq(users.id, userId));
    if (user && (await this.claim(this.db, userId, user.verifiedAt ? user.email : null, user.phone)) > 0) return;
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
    const email = input.email ?? null;
    const phone = input.phone ?? null;
    const row = await this.db.transaction(async (tx) => {
      const [created] = await tx
        .insert(testGuests)
        .values({ name: input.name ?? null, email, emailKey: email ? normalizeEmailAlias(email) : null, phone, createdBy: ctx.principal?.userId ?? null })
        .onConflictDoNothing()
        .returning();
      if (!created) throw errors.conflict('GUEST_ALREADY_INVITED', 'Convidado já está na lista', 'Esse e-mail ou telefone já está na lista de convidados.');
      // A trilha é append-only: só o contato mascarado.
      await this.audit.record(tx, ctx, { action: 'test_guest.add', targetType: 'test_guest', targetId: created.id, after: { email: email ? maskEmail(email) : null, phone: phone ? maskPhone(phone) : null } });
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
