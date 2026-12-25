SET LOCAL lock_timeout = '5s';--> statement-breakpoint
CREATE TABLE "test_guests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(80),
	"email" varchar(254),
	"email_key" varchar(254),
	"phone" varchar(11),
	"claimed_by_user_id" uuid,
	"claimed_at" timestamp with time zone,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "test_guests_contact_chk" CHECK ("test_guests"."email" is not null or "test_guests"."phone" is not null),
	CONSTRAINT "test_guests_email_key_chk" CHECK (("test_guests"."email" is null) = ("test_guests"."email_key" is null))
);
--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "direct_address_key" SET DATA TYPE varchar(64);--> statement-breakpoint
ALTER TABLE "feature_flags" ADD COLUMN "confirmed_provider" varchar(20);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "no_show_review_requested_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "no_show_review_note" varchar(300);--> statement-breakpoint
ALTER TABLE "test_guests" ADD CONSTRAINT "test_guests_claimed_by_user_id_users_id_fk" FOREIGN KEY ("claimed_by_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "test_guests" ADD CONSTRAINT "test_guests_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "test_guests_email_uq" ON "test_guests" USING btree ("email_key") WHERE "test_guests"."email_key" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "test_guests_phone_uq" ON "test_guests" USING btree ("phone") WHERE "test_guests"."phone" is not null;--> statement-breakpoint
CREATE INDEX "test_guests_claimed_idx" ON "test_guests" USING btree ("claimed_by_user_id") WHERE "test_guests"."claimed_by_user_id" is not null;--> statement-breakpoint
CREATE INDEX "test_guests_created_idx" ON "test_guests" USING btree ("created_at","id");--> statement-breakpoint
-- SEC-240: as chaves antiabuso (HMAC de CEP+número e de aparelho) só existem enquanto o pedido está aberto. O gatilho vale para TODO caminho que
-- encerra um pedido (loja, cliente, sistema, admin), na mesma transação.
CREATE OR REPLACE FUNCTION orders_clear_antiabuse_keys() RETURNS trigger LANGUAGE plpgsql AS $fn$
BEGIN
  IF NEW.status IN ('delivered', 'cancelled', 'refused', 'expired') THEN
    NEW.direct_address_key := NULL;
    NEW.direct_device_hash := NULL;
  END IF;
  RETURN NEW;
END
$fn$;--> statement-breakpoint
CREATE TRIGGER orders_clear_antiabuse_keys BEFORE INSERT OR UPDATE ON "orders" FOR EACH ROW
  WHEN (NEW.direct_address_key IS NOT NULL OR NEW.direct_device_hash IS NOT NULL)
  EXECUTE FUNCTION orders_clear_antiabuse_keys();--> statement-breakpoint
-- Chaves gravadas no formato antigo (CEP em claro, SHA-256 sem chave): apagadas (não há produção).
UPDATE "orders" SET "direct_address_key" = NULL, "direct_device_hash" = NULL WHERE "direct_address_key" IS NOT NULL OR "direct_device_hash" IS NOT NULL;
