-- Reversão da 0070_v12_round_c (DEC-161 B2). Rodar como webag_migrator, numa transação (psql -1 -f), ANTES de 0069 e das anteriores.
-- PERDE o valor devolvido dos pedidos sem pagamento no app: o resultado simulado volta a não descontar as devoluções (o valor segue em exchange_requests).
SET LOCAL lock_timeout = '5s';
ALTER TABLE IF EXISTS "orders" DROP CONSTRAINT IF EXISTS "orders_direct_refunded_chk";
ALTER TABLE IF EXISTS "orders" DROP COLUMN IF EXISTS "direct_refunded_cents";
DELETE FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = 1798195641416;
