SET LOCAL lock_timeout = '5s';--> statement-breakpoint
CREATE TABLE "app_releases" (
	"platform" text PRIMARY KEY NOT NULL,
	"min_version" varchar(20),
	"latest_version" varchar(20),
	"download_url" varchar(300),
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	CONSTRAINT "app_releases_platform_chk" CHECK ("app_releases"."platform" in ('android', 'ios'))
);
--> statement-breakpoint
ALTER TABLE "dashboard_daily_facts" DROP CONSTRAINT "dashboard_daily_facts_payment_enum";--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "settlement" text DEFAULT 'in_app' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "delivery_by" text DEFAULT 'webag' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "direct_address_key" varchar(40);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "direct_device_hash" varchar(64);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "commission_returned_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "no_show_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "no_show_reason" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "no_show_waived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "no_show_waived_by" uuid;--> statement-breakpoint
ALTER TABLE "stores" ADD COLUMN "location_source" text;--> statement-breakpoint
ALTER TABLE "app_releases" ADD CONSTRAINT "app_releases_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_no_show_waived_by_users_id_fk" FOREIGN KEY ("no_show_waived_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_direct_open_user_idx" ON "orders" USING btree ("user_id") WHERE "orders"."settlement" = 'direct' and "orders"."status" not in ('delivered', 'cancelled', 'refused', 'expired');--> statement-breakpoint
CREATE INDEX "orders_direct_open_address_idx" ON "orders" USING btree ("direct_address_key") WHERE "orders"."direct_address_key" is not null and "orders"."status" not in ('delivered', 'cancelled', 'refused', 'expired');--> statement-breakpoint
CREATE INDEX "orders_direct_open_device_idx" ON "orders" USING btree ("direct_device_hash") WHERE "orders"."direct_device_hash" is not null and "orders"."status" not in ('delivered', 'cancelled', 'refused', 'expired');--> statement-breakpoint
CREATE INDEX "orders_no_show_idx" ON "orders" USING btree ("user_id","no_show_at") WHERE "orders"."no_show_at" is not null;--> statement-breakpoint
ALTER TABLE "dashboard_daily_facts" ADD CONSTRAINT "dashboard_daily_facts_payment_enum" CHECK ("dashboard_daily_facts"."payment_method" in ('pix', 'card', 'on_delivery'));--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_settlement_chk" CHECK ("orders"."settlement" in ('in_app', 'direct') and "orders"."delivery_by" in ('webag', 'store') and ("orders"."settlement" = 'direct') = ("orders"."payment_method" = 'on_delivery') and ("orders"."settlement" <> 'direct' or ("orders"."payment_attempt_id" is null and "orders"."application_fee_cents" = 0 and "orders"."service_fee_cents" = 0 and "orders"."discount_cents" = 0)));--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_commission_returned_chk" CHECK ("orders"."commission_returned_cents" >= 0 and "orders"."commission_returned_cents" <= "orders"."commission_cents");