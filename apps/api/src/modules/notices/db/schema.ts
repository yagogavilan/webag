import { sql } from 'drizzle-orm';
import { boolean, check, date, index, integer, pgTable, primaryKey, smallint, text, timestamp, uniqueIndex, uuid, varchar } from 'drizzle-orm/pg-core';
import { users } from '../../identity/db/schema.js';
import { mediaAssets } from '../../media/db/schema.js';
import { stores } from '../../stores/db/schema.js';

/**
 * WB-413 / RN-T14: o cliente ativa os avisos de UMA loja. O consentimento (LGPD art. 7º, I) fica com a versão do texto exibido e a data;
 * desativar grava `unfollowedAt` (prova do período em que valeu). `id` é o da ADESÃO: é o que o cursor da lista do lojista usa, nunca o da conta.
 */
export const storeFollows = pgTable(
  'store_follows',
  {
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    id: uuid().notNull().default(sql`gen_random_uuid()`),
    consentVersion: varchar({ length: 10 }).notNull(),
    followedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    unfollowedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.storeId] }),
    uniqueIndex('store_follows_id_uq').on(t.id),
    index('store_follows_store_active_idx').on(t.storeId, t.followedAt, t.id).where(sql`${t.unfollowedAt} is null`),
  ],
);

/** RN-T17: limites PADRÃO para loja nova (uma linha, `id = 1`). Mudar o padrão não altera as lojas que já existem. */
export const storeNoticeDefaults = pgTable(
  'store_notice_defaults',
  {
    id: smallint().primaryKey().default(1),
    perDay: integer().notNull(),
    perWeek: integer().notNull(),
    perMonth: integer().notNull(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [check('store_notice_defaults_single', sql`${t.id} = 1`), check('store_notice_defaults_order', sql`${t.perDay} >= 0 and ${t.perDay} <= ${t.perWeek} and ${t.perWeek} <= ${t.perMonth}`)],
);

/** DEC-149/156: envio de push por loja. Loja nova nasce DESLIGADA; só o super admin liga e muda os limites. */
export const storeNoticeLimits = pgTable(
  'store_notice_limits',
  {
    storeId: uuid()
      .primaryKey()
      .references(() => stores.id, { onDelete: 'cascade' }),
    enabled: boolean().notNull().default(false),
    perDay: integer().notNull(),
    perWeek: integer().notNull(),
    perMonth: integer().notNull(),
    /** WB-414 C9: a loja aceitou que o anunciado é oferta a cumprir (no 1º aviso). */
    offerAcceptedAt: timestamp({ withTimezone: true }),
    offerAcceptedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [check('store_notice_limits_order', sql`${t.perDay} >= 0 and ${t.perDay} <= ${t.perWeek} and ${t.perWeek} <= ${t.perMonth}`)],
);

/**
 * `scheduled` (espera a janela) -> `sending` -> `sent` (push saiu: conta no limite). `page_only`: publicado só na página (não conta).
 * `failed`: nenhum push saiu por falha (não conta). `cancelled`: cancelado antes do envio (não conta).
 */
export const NOTICE_STATUSES = ['scheduled', 'sending', 'sent', 'page_only', 'failed', 'cancelled'] as const;
export type NoticeStatus = (typeof NOTICE_STATUSES)[number];
/** Estados que consomem o limite da loja. */
export const COUNTING_STATUSES: readonly NoticeStatus[] = ['scheduled', 'sending', 'sent'];

/** WB-414: novidade da loja. Nunca é apagada do banco (histórico e auditoria); "apagar" preenche `removedAt`. */
export const storeNotices = pgTable(
  'store_notices',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: 'cascade' }),
    authorUserId: uuid()
      .notNull()
      .references(() => users.id),
    text: varchar({ length: 120 }).notNull(),
    imageAssetId: uuid().references(() => mediaAssets.id),
    status: text({ enum: NOTICE_STATUSES }).notNull(),
    /** Dia de São Paulo em que o push conta no limite (RN-T18: agendado conta no dia do envio). */
    pushDay: date(),
    scheduledFor: timestamp({ withTimezone: true }),
    /** Visível na página da loja desde aqui, por 7 dias. */
    publishedAt: timestamp({ withTimezone: true }),
    expiresAt: timestamp({ withTimezone: true }),
    sentAt: timestamp({ withTimezone: true }),
    /** Quantos clientes receberam o push. */
    recipientsCount: integer().notNull().default(0),
    /** Posse temporária do envio (um processo por vez; vencida, outro assume). */
    leaseUntil: timestamp({ withTimezone: true }),
    removedAt: timestamp({ withTimezone: true }),
    removedBy: text({ enum: ['store', 'admin'] }),
    removalReason: varchar({ length: 200 }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('store_notices_store_idx').on(t.storeId, t.createdAt.desc(), t.id.desc()),
    index('store_notices_quota_idx').on(t.storeId, t.pushDay).where(sql`${t.status} in ('scheduled', 'sending', 'sent')`),
    index('store_notices_page_idx').on(t.storeId, t.publishedAt).where(sql`${t.removedAt} is null and ${t.publishedAt} is not null`),
    index('store_notices_pending_idx').on(t.scheduledFor).where(sql`${t.status} in ('scheduled', 'sending')`),
    check('store_notices_status_chk', sql`${t.status} in ('scheduled', 'sending', 'sent', 'page_only', 'failed', 'cancelled')`),
  ],
);

/**
 * Fan-out sem fila externa (ADR-022): uma linha por (aviso, cliente), marcada ANTES de chamar o provedor. No máximo 1 push por aviso e pessoa,
 * mesmo com queda no meio ou duas varreduras juntas. Também é a base do teto por cliente (RN-T19).
 */
export const storeNoticeRecipients = pgTable(
  'store_notice_recipients',
  {
    noticeId: uuid()
      .notNull()
      .references(() => storeNotices.id, { onDelete: 'cascade' }),
    userId: uuid()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text({ enum: ['pending', 'sent', 'capped', 'no_device', 'unfollowed', 'skipped', 'failed'] }).notNull().default('pending'),
    sentAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    primaryKey({ columns: [t.noticeId, t.userId] }),
    index('store_notice_recipients_pending_idx').on(t.noticeId).where(sql`${t.status} = 'pending'`),
    index('store_notice_recipients_cap_idx').on(t.userId, t.sentAt).where(sql`${t.status} = 'sent'`),
  ],
);
