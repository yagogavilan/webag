-- Reversão da 0069_v12_notices_promos (v1.2 leva B). Rodar como webag_migrator, numa transação (psql -1 -f), ANTES de 0068 e das anteriores.
-- PERDE os dados de novidades, adesões (consentimentos), limites por loja e páginas de promoção. Banners que apontam para `promo`/`campaign` são
-- apagados (a API anterior não conhece esses destinos); imagens de novidade ficam no storage.
SET LOCAL lock_timeout = '5s';
DROP TABLE IF EXISTS "store_notice_recipients";
DROP TABLE IF EXISTS "store_notices";
DROP TABLE IF EXISTS "store_notice_limits";
DROP TABLE IF EXISTS "store_notice_defaults";
DROP TABLE IF EXISTS "store_follows";
DROP TABLE IF EXISTS "promo_page_items";
DROP TABLE IF EXISTS "promo_pages";
DO $do$ BEGIN
  IF to_regclass('public.banners') IS NOT NULL THEN
    DELETE FROM "banners" WHERE "destination_type" IN ('promo', 'campaign');
  END IF;
  IF to_regclass('public.content_reports') IS NOT NULL THEN
    DELETE FROM "content_reports" WHERE "target_type" = 'store_notice';
  END IF;
END $do$;
DELETE FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = 1798191436179;
