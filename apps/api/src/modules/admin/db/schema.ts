import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigserial,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from '../../identity/db/schema.js';

/** WB-118: regiões. Geografia (PostGIS) entra com o ADR-008 na Onda 3. */
export const cities = pgTable(
  'cities',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    name: varchar({ length: 80 }).notNull(),
    state: varchar({ length: 2 }).notNull().default('SP'),
    slug: varchar({ length: 80 }).notNull(),
    active: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('cities_slug_uq').on(t.slug)],
);

export const neighborhoods = pgTable(
  'neighborhoods',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    cityId: uuid()
      .notNull()
      .references(() => cities.id, { onDelete: 'cascade' }),
    name: varchar({ length: 80 }).notNull(),
    active: boolean().notNull().default(true),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('neighborhoods_city_name_uq').on(t.cityId, sql`lower(${t.name})`)],
);

/** Modelo de categoria (WB-375): só sugestões e avisos; a única exigência (`descriptionRequired`) vive em coluna própria. */
export interface CategoryTemplateJson {
  attributes: { name: string; values: string[] }[];
  sizeChartHint: boolean;
  noVoluntaryExchangeHint: boolean;
}

/** WB-106: 2 níveis (categoria > subcategoria). */
export const categories = pgTable(
  'categories',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    parentId: uuid().references((): AnyPgColumn => categories.id),
    name: varchar({ length: 30 }).notNull(),
    icon: varchar({ length: 40 }).notNull(),
    position: integer().notNull().default(0),
    active: boolean().notNull().default(true),
    /** WB-375 / ADR-018 D13: modelo da categoria (atributos e valores sugeridos, avisos). Só sugere; nada é obrigatório além de `descriptionRequired`. */
    template: jsonb().$type<CategoryTemplateJson>(),
    /** RN-Q1 / DEC-106: a descrição é obrigatória ao publicar, nas duas vias (rápida e formulário completo). */
    descriptionRequired: boolean().notNull().default(false),
    descriptionMinChars: smallint().notNull().default(20),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Nome único dentro do mesmo nível (parent nulo = raiz).
    uniqueIndex('categories_level_name_uq').on(
      sql`coalesce(${t.parentId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
      sql`lower(${t.name})`,
    ),
  ],
);

/** WB-119: valor atual de cada parâmetro (definição, faixa e padrão vivem em `parameters.definitions.ts`). */
export const parameters = pgTable('parameters', {
  key: varchar({ length: 80 }).primaryKey(),
  value: jsonb().$type<string | number>().notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
});

/** Histórico de alterações (append-only). */
export const parameterHistory = pgTable(
  'parameter_history',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    key: varchar({ length: 80 }).notNull(),
    oldValue: jsonb().$type<string | number | null>(),
    newValue: jsonb().$type<string | number>().notNull(),
    reason: text().notNull(),
    changedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    changedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('parameter_history_key_idx').on(t.key, t.changedAt)],
);

/** WB-120. */
export const featureFlags = pgTable('feature_flags', {
  key: varchar({ length: 60 }).primaryKey(),
  enabled: boolean().notNull(),
  description: text().notNull(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
  /** SEC-237: provedor de pagamento em vigor quando o admin confirmou a flag `pagamento_no_app`. Trocar de provedor exige confirmar de novo. */
  confirmedProvider: varchar({ length: 20 }),
});

/**
 * WB-121 (DEC-073): modo manutenção. UMA linha (`id = 1`): enquanto `enabled`, a API recusa pedido NOVO (503 `MAINTENANCE`); leitura, pedidos
 * em andamento, webhooks do provedor e o painel admin seguem. Quem ligou, quando e a mensagem ficam aqui; a trilha completa, na auditoria.
 */
export const maintenanceState = pgTable(
  'maintenance_state',
  {
    id: integer().primaryKey().default(1),
    enabled: boolean().notNull().default(false),
    /** Texto mostrado ao cliente ("Voltamos já"). */
    message: varchar({ length: 200 }),
    /** Previsão de volta (informativa; não liga nem desliga sozinha: o agendamento, WB-121 C4, é fase 2). */
    expectedBackAt: timestamp({ withTimezone: true }),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [check('maintenance_state_singleton_chk', sql`${t.id} = 1`)],
);

/** `exchange_policy` (DEC-081): política pública de trocas e reembolsos. Informativa: não entra no aceite do cadastro (`requiredDocumentTypes`). */
export const LEGAL_DOCUMENT_TYPES = ['customer_terms', 'merchant_terms', 'privacy', 'exchange_policy'] as const;
export type LegalDocumentType = (typeof LEGAL_DOCUMENT_TYPES)[number];

/** WB-117: versões imutáveis. A vigente é a de maior versão com `effective_at <= now()`. */
export const legalDocuments = pgTable(
  'legal_documents',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    type: text({ enum: LEGAL_DOCUMENT_TYPES }).notNull(),
    version: integer().notNull(),
    title: varchar({ length: 120 }).notNull(),
    content: text().notNull(),
    effectiveAt: timestamp({ withTimezone: true }).notNull(),
    /** Mudança relevante: exige novo aceite no próximo uso (WB-117 C2). */
    relevantChange: boolean().notNull().default(false),
    /** "O que mudou", para a tela de aceite e o histórico (WB-117). */
    changeSummary: text(),
    publishedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('legal_documents_type_version_uq').on(t.type, t.version)],
);

/** WB-123 / SEC-074: append-only (trigger na migração `append_only_guards`). */
export const auditLog = pgTable(
  'audit_log',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    at: timestamp({ withTimezone: true }).notNull().defaultNow(),
    actorId: uuid().references(() => users.id, { onDelete: 'set null' }),
    /** Perfil de admin ou papel do ator no momento da ação. */
    actorRole: text(),
    action: text().notNull(),
    targetType: text(),
    targetId: text(),
    before: jsonb().$type<Record<string, unknown> | null>(),
    after: jsonb().$type<Record<string, unknown> | null>(),
    ip: text(),
    /** Aparelho de quem agiu (cabeçalho cortado em 300 caracteres); mostrado como rótulo curto no painel. */
    userAgent: text(),
    requestId: text(),
    reason: text(),
    /** v1.1 R1 (D9): loja a que a ação se refere (histórico por loja, ficha 360). Nulo nas linhas anteriores à R1: o gatilho append-only impede o backfill. Sem FK de propósito. */
    storeId: uuid(),
  },
  (t) => [
    index('audit_log_store_at_idx').on(t.storeId, t.at.desc(), t.id.desc()),
    index('audit_log_at_idx').on(t.at),
    index('audit_log_actor_idx').on(t.actorId, t.at),
    index('audit_log_target_idx').on(t.targetType, t.targetId, t.at),
    index('audit_log_action_idx').on(t.action, t.at),
  ],
);

/** v1.2 (WB-406 C5): versão mínima do app e link de atualização, uma linha por plataforma. Sem linha = sem bloqueio. */
export const appReleases = pgTable(
  'app_releases',
  {
    platform: text({ enum: ['android', 'ios'] }).primaryKey(),
    minVersion: varchar({ length: 20 }),
    latestVersion: varchar({ length: 20 }),
    downloadUrl: varchar({ length: 300 }),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedBy: uuid().references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [check('app_releases_platform_chk', sql`${t.platform} in ('android', 'ios')`)],
);

/**
 * SEC-234 / DEC-159: lista de convidados do teste fechado (flag `teste_fechado`). Uma linha é UMA pessoa (e-mail; o telefone é só anotação) e vale para UMA conta:
 * quem CONFIRMAR o e-mail primeiro a "reivindica" (`claimedByUserId`, SEC-241), então apelidos do mesmo e-mail não geram uma segunda conta. `emailKey` é o e-mail
 * normalizado (sem `+tag`, sem pontos no Gmail). Dado pessoal: apagado na exclusão da conta de quem reivindicou.
 */
export const testGuests = pgTable(
  'test_guests',
  {
    id: uuid().primaryKey().default(sql`gen_random_uuid()`),
    name: varchar({ length: 80 }),
    email: varchar({ length: 254 }),
    emailKey: varchar({ length: 254 }),
    phone: varchar({ length: 11 }),
    claimedByUserId: uuid().references(() => users.id, { onDelete: 'cascade' }),
    claimedAt: timestamp({ withTimezone: true }),
    createdBy: uuid().references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check('test_guests_contact_chk', sql`${t.email} is not null or ${t.phone} is not null`),
    check('test_guests_email_key_chk', sql`(${t.email} is null) = (${t.emailKey} is null)`),
    uniqueIndex('test_guests_email_uq').on(t.emailKey).where(sql`${t.emailKey} is not null`),
    uniqueIndex('test_guests_phone_uq').on(t.phone).where(sql`${t.phone} is not null`),
    index('test_guests_claimed_idx').on(t.claimedByUserId).where(sql`${t.claimedByUserId} is not null`),
    index('test_guests_created_idx').on(t.createdAt, t.id),
  ],
);
