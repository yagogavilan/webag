-- Reversão da 0071_media_processing_lease (SEC-246, BUG-067). Rodar como webag_migrator, numa transação (psql -1 -f), ANTES de 0070 e das anteriores.
-- Não perde dado de negócio: a coluna só guarda a reserva de quem está processando um upload. Reverter junto com a imagem da API anterior.
SET LOCAL lock_timeout = '5s';
ALTER TABLE IF EXISTS "media_assets" DROP COLUMN IF EXISTS "processing_until";
DELETE FROM "drizzle"."__drizzle_migrations" WHERE "created_at" = 1798260908220;
