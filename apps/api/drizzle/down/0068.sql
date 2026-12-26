-- Reversão da 0068_v12_security_fixes (SEC-234 a 240). Rodar como webag_migrator, numa transação (psql -1 -f), ANTES de 0067 e das anteriores.
-- Apaga a lista de convidados (refazer no admin), a confirmação do provedor de pagamento e o texto dos pedidos de revisão de falta.
SET LOCAL lock_timeout = '5s';
DROP TRIGGER IF EXISTS "orders_clear_antiabuse_keys" ON "orders";
DROP FUNCTION IF EXISTS orders_clear_antiabuse_keys();
DO $do$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'direct_address_key') THEN
    UPDATE "orders" SET "direct_address_key" = NULL WHERE "direct_address_key" IS NOT NULL;
    ALTER TABLE "orders" ALTER COLUMN "direct_address_key" SET DATA TYPE varchar(40);
  END IF;
END $do$;
ALTER TABLE IF EXISTS "orders" DROP COLUMN IF EXISTS "no_show_review_requested_at", DROP COLUMN IF EXISTS "no_show_review_note";
ALTER TABLE IF EXISTS "feature_flags" DROP COLUMN IF EXISTS "confirmed_provider";
DROP TABLE IF EXISTS "test_guests";
DELETE FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = 1798189505436;
