-- Reversão da 0067_v12_direct_to_store (v1.2, ADR-021). Rodar como webag_migrator, numa transação (psql -1 -f), ANTES de 0066 e das anteriores.
-- RECUSA rodar se já existir pedido sem pagamento no app: sem a coluna `settlement` ele passaria a parecer venda paga (receita e comissão falsas).
-- Nesse caso a volta é pela restauração do backup, não por este script. Apaga `app_releases` (configuração, refazer no admin) e os pontos `location_source`.
SET LOCAL lock_timeout = '5s';
DO $do$ BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'orders' AND column_name = 'settlement') THEN
    IF EXISTS (SELECT 1 FROM "orders" WHERE "payment_method" = 'on_delivery') THEN
      RAISE EXCEPTION 'há pedidos sem pagamento no app: a 0067 não pode ser revertida por script';
    END IF;
  END IF;
END $do$;
ALTER TABLE IF EXISTS "orders" DROP CONSTRAINT IF EXISTS "orders_settlement_chk";
ALTER TABLE IF EXISTS "orders" DROP CONSTRAINT IF EXISTS "orders_commission_returned_chk";
ALTER TABLE IF EXISTS "orders" DROP CONSTRAINT IF EXISTS "orders_no_show_waived_by_users_id_fk";
DROP INDEX IF EXISTS "orders_direct_open_user_idx";
DROP INDEX IF EXISTS "orders_direct_open_address_idx";
DROP INDEX IF EXISTS "orders_direct_open_device_idx";
DROP INDEX IF EXISTS "orders_no_show_idx";
ALTER TABLE IF EXISTS "orders"
  DROP COLUMN IF EXISTS "settlement",
  DROP COLUMN IF EXISTS "delivery_by",
  DROP COLUMN IF EXISTS "direct_address_key",
  DROP COLUMN IF EXISTS "direct_device_hash",
  DROP COLUMN IF EXISTS "commission_returned_cents",
  DROP COLUMN IF EXISTS "no_show_at",
  DROP COLUMN IF EXISTS "no_show_reason",
  DROP COLUMN IF EXISTS "no_show_waived_at",
  DROP COLUMN IF EXISTS "no_show_waived_by";
ALTER TABLE IF EXISTS "stores" DROP COLUMN IF EXISTS "location_source";
DROP TABLE IF EXISTS "app_releases";
ALTER TABLE IF EXISTS "dashboard_daily_facts" DROP CONSTRAINT IF EXISTS "dashboard_daily_facts_payment_enum";
DO $do$ BEGIN
  IF to_regclass('public.dashboard_daily_facts') IS NOT NULL THEN
    DELETE FROM "dashboard_daily_facts" WHERE "payment_method" = 'on_delivery';
    ALTER TABLE "dashboard_daily_facts" ADD CONSTRAINT "dashboard_daily_facts_payment_enum" CHECK ("payment_method" in ('pix', 'card'));
  END IF;
END $do$;
DELETE FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = 1798181216080;
