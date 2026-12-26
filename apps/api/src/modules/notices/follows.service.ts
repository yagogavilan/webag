import { Inject, Injectable } from '@nestjs/common';
import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import { DRIZZLE, type Db } from '../../platform/database/database.module.js';
import { AppError, errors } from '../../platform/http/app-error.js';
import { decodeCursor, encodeCursor, parseLimit, timestampCursorBefore, timestampOrderDesc } from '../../platform/http/pagination.js';
import { userAddresses } from '../addresses/db/schema.js';
import { users } from '../identity/db/schema.js';
import { MediaService } from '../media/index.js';
import { mediaAssets } from '../media/db/schema.js';
import { stores } from '../stores/db/schema.js';
import { storeFollows } from './db/schema.js';

/** RN-T14: o texto que o cliente lê antes de ativar. Mudou o texto, sobe a versão. */
export const FOLLOW_CONSENT = { version: '1', text: 'A loja verá seu primeiro nome e seu bairro. Nunca telefone, e-mail ou endereço.' } as const;

/** WB-413 (opt-in do cliente por loja) e WB-418 (a lista que o dono vê: só primeiro nome e bairro). */
@Injectable()
export class FollowsService {
  constructor(
    @Inject(DRIZZLE) private readonly db: Db,
    private readonly media: MediaService,
  ) {}

  private async assertStore(storeId: string): Promise<void> {
    const [store] = await this.db.select({ status: stores.status }).from(stores).where(eq(stores.id, storeId));
    if (store?.status !== 'approved') throw errors.notFound('Loja não encontrada.');
  }

  async state(userId: string, storeId: string) {
    const [row] = await this.db.select().from(storeFollows).where(and(eq(storeFollows.userId, userId), eq(storeFollows.storeId, storeId)));
    const following = row !== undefined && row.unfollowedAt === null;
    return { storeId, following, followedAt: following ? row.followedAt.toISOString() : null, consentVersion: FOLLOW_CONSENT.version, consentText: FOLLOW_CONSENT.text };
  }

  /** Repetir não muda a data do consentimento; reativar depois de desligar é um consentimento novo. */
  async follow(userId: string, storeId: string, acceptedTextVersion: string) {
    if (acceptedTextVersion !== FOLLOW_CONSENT.version) throw new AppError(409, 'CONSENT_OUTDATED', 'Texto de consentimento atualizado', { detail: 'Leia o aviso de novo antes de ativar.' });
    await this.assertStore(storeId);
    await this.db
      .insert(storeFollows)
      .values({ userId, storeId, consentVersion: FOLLOW_CONSENT.version })
      .onConflictDoUpdate({
        target: [storeFollows.userId, storeFollows.storeId],
        set: { unfollowedAt: null, consentVersion: FOLLOW_CONSENT.version, followedAt: sql`case when ${storeFollows.unfollowedAt} is null then ${storeFollows.followedAt} else now() end` },
      });
    return this.state(userId, storeId);
  }

  /** WB-413 C4: um toque; vale inclusive para aviso já agendado. Idempotente e funciona com a loja suspensa. */
  async unfollow(userId: string, storeId: string): Promise<void> {
    await this.db.update(storeFollows).set({ unfollowedAt: new Date() }).where(and(eq(storeFollows.userId, userId), eq(storeFollows.storeId, storeId), isNull(storeFollows.unfollowedAt)));
  }

  /** As lojas cujos avisos o cliente recebe (WB-413 C5). */
  async mine(userId: string, query: { cursor?: string | undefined; limit?: string | undefined }) {
    const limit = parseLimit(query.limit);
    const cursor = decodeCursor<{ at: string; id: string }>(query.cursor);
    const rows = await this.db
      .select({ follow: storeFollows, store: { name: stores.name, status: stores.status }, logo: mediaAssets })
      .from(storeFollows)
      .innerJoin(stores, eq(stores.id, storeFollows.storeId))
      .leftJoin(mediaAssets, eq(mediaAssets.id, stores.logoAssetId))
      .where(and(eq(storeFollows.userId, userId), isNull(storeFollows.unfollowedAt), timestampCursorBefore(storeFollows.followedAt, storeFollows.id, cursor)))
      .orderBy(...timestampOrderDesc(storeFollows.followedAt, storeFollows.id))
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      data: page.map((r) => ({ storeId: r.follow.storeId, storeName: r.store.name ?? '', logo: { urls: (r.logo ? this.media.publicVariants(r.logo) : null) ?? {} }, available: r.store.status === 'approved', followedAt: r.follow.followedAt.toISOString() })),
      nextCursor: rows.length > limit && last ? encodeCursor({ at: last.follow.followedAt.toISOString(), id: last.follow.id }) : null,
    };
  }

  async count(storeId: string): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(storeFollows)
      .innerJoin(users, eq(users.id, storeFollows.userId))
      .where(and(eq(storeFollows.storeId, storeId), isNull(storeFollows.unfollowedAt), eq(users.status, 'active')));
    return row?.n ?? 0;
  }

  /**
   * WB-418 / RN-T16: o dono vê SÓ o primeiro nome e o bairro (do endereço padrão, ou do mais recente). Nenhum sobrenome, contato, endereço nem
   * identificador de conta sai daqui (o cursor usa o id da adesão).
   */
  async followers(storeId: string, query: { cursor?: string | undefined; limit?: string | undefined }) {
    const limit = parseLimit(query.limit);
    const cursor = decodeCursor<{ at: string; id: string }>(query.cursor);
    const neighborhood = sql<string | null>`(select ${userAddresses.neighborhood} from ${userAddresses} where ${userAddresses.userId} = ${storeFollows.userId} order by ${userAddresses.isDefault} desc, ${userAddresses.createdAt} desc limit 1)`;
    const rows = await this.db
      .select({ name: users.name, neighborhood, at: storeFollows.followedAt, id: storeFollows.id })
      .from(storeFollows)
      .innerJoin(users, eq(users.id, storeFollows.userId))
      .where(and(eq(storeFollows.storeId, storeId), isNull(storeFollows.unfollowedAt), eq(users.status, 'active'), timestampCursorBefore(storeFollows.followedAt, storeFollows.id, cursor)))
      .orderBy(...timestampOrderDesc(storeFollows.followedAt, storeFollows.id))
      .limit(limit + 1);
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    return {
      total: await this.count(storeId),
      data: page.map((r) => ({ firstName: r.name.trim().split(/\s+/)[0] ?? '', neighborhood: r.neighborhood?.trim() || null })),
      nextCursor: rows.length > limit && last ? encodeCursor({ at: last.at.toISOString(), id: last.id }) : null,
    };
  }

  /** Lojas seguidas (para a loja filtrar quem ainda é destinatário): usado pelo envio. */
  async activeFollowers(exec: Db | Parameters<Parameters<Db['transaction']>[0]>[0], storeId: string): Promise<string[]> {
    const rows = await exec
      .select({ userId: storeFollows.userId })
      .from(storeFollows)
      .innerJoin(users, eq(users.id, storeFollows.userId))
      .where(and(eq(storeFollows.storeId, storeId), isNull(storeFollows.unfollowedAt), eq(users.status, 'active')))
      .orderBy(desc(storeFollows.followedAt));
    return rows.map((r) => r.userId);
  }
}
