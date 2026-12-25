SET LOCAL lock_timeout = '5s';--> statement-breakpoint
CREATE TABLE "promo_page_items" (
	"page_id" uuid NOT NULL,
	"position" smallint NOT NULL,
	"store_id" uuid,
	"product_id" uuid,
	CONSTRAINT "promo_page_items_page_id_position_pk" PRIMARY KEY("page_id","position"),
	CONSTRAINT "promo_page_items_one_target" CHECK (("promo_page_items"."store_id" is null) <> ("promo_page_items"."product_id" is null))
);
--> statement-breakpoint
CREATE TABLE "promo_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(40) NOT NULL,
	"text" varchar(200) DEFAULT '' NOT NULL,
	"image_asset_id" uuid NOT NULL,
	"city_id" uuid,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "promo_pages_period" CHECK ("promo_pages"."ends_at" is null or "promo_pages"."ends_at" > "promo_pages"."starts_at")
);
--> statement-breakpoint
CREATE TABLE "store_follows" (
	"user_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"id" uuid DEFAULT gen_random_uuid() NOT NULL,
	"consent_version" varchar(10) NOT NULL,
	"followed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"unfollowed_at" timestamp with time zone,
	CONSTRAINT "store_follows_user_id_store_id_pk" PRIMARY KEY("user_id","store_id")
);
--> statement-breakpoint
CREATE TABLE "store_notice_defaults" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"per_day" integer NOT NULL,
	"per_week" integer NOT NULL,
	"per_month" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	CONSTRAINT "store_notice_defaults_single" CHECK ("store_notice_defaults"."id" = 1),
	CONSTRAINT "store_notice_defaults_order" CHECK ("store_notice_defaults"."per_day" >= 0 and "store_notice_defaults"."per_day" <= "store_notice_defaults"."per_week" and "store_notice_defaults"."per_week" <= "store_notice_defaults"."per_month")
);
--> statement-breakpoint
CREATE TABLE "store_notice_limits" (
	"store_id" uuid PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"per_day" integer NOT NULL,
	"per_week" integer NOT NULL,
	"per_month" integer NOT NULL,
	"offer_accepted_at" timestamp with time zone,
	"offer_accepted_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_by" uuid,
	CONSTRAINT "store_notice_limits_order" CHECK ("store_notice_limits"."per_day" >= 0 and "store_notice_limits"."per_day" <= "store_notice_limits"."per_week" and "store_notice_limits"."per_week" <= "store_notice_limits"."per_month")
);
--> statement-breakpoint
CREATE TABLE "store_notice_recipients" (
	"notice_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"sent_at" timestamp with time zone,
	CONSTRAINT "store_notice_recipients_notice_id_user_id_pk" PRIMARY KEY("notice_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "store_notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"author_user_id" uuid NOT NULL,
	"text" varchar(120) NOT NULL,
	"image_asset_id" uuid,
	"status" text NOT NULL,
	"push_day" date,
	"scheduled_for" timestamp with time zone,
	"published_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"recipients_count" integer DEFAULT 0 NOT NULL,
	"lease_until" timestamp with time zone,
	"removed_at" timestamp with time zone,
	"removed_by" text,
	"removal_reason" varchar(200),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_notices_status_chk" CHECK ("store_notices"."status" in ('scheduled', 'sending', 'sent', 'page_only', 'failed', 'cancelled'))
);
--> statement-breakpoint
ALTER TABLE "promo_page_items" ADD CONSTRAINT "promo_page_items_page_id_promo_pages_id_fk" FOREIGN KEY ("page_id") REFERENCES "public"."promo_pages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promo_page_items" ADD CONSTRAINT "promo_page_items_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promo_page_items" ADD CONSTRAINT "promo_page_items_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promo_pages" ADD CONSTRAINT "promo_pages_image_asset_id_media_assets_id_fk" FOREIGN KEY ("image_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promo_pages" ADD CONSTRAINT "promo_pages_city_id_cities_id_fk" FOREIGN KEY ("city_id") REFERENCES "public"."cities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "promo_pages" ADD CONSTRAINT "promo_pages_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_follows" ADD CONSTRAINT "store_follows_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_follows" ADD CONSTRAINT "store_follows_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_notice_defaults" ADD CONSTRAINT "store_notice_defaults_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_notice_limits" ADD CONSTRAINT "store_notice_limits_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_notice_limits" ADD CONSTRAINT "store_notice_limits_offer_accepted_by_users_id_fk" FOREIGN KEY ("offer_accepted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_notice_limits" ADD CONSTRAINT "store_notice_limits_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_notice_recipients" ADD CONSTRAINT "store_notice_recipients_notice_id_store_notices_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."store_notices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_notice_recipients" ADD CONSTRAINT "store_notice_recipients_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_notices" ADD CONSTRAINT "store_notices_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_notices" ADD CONSTRAINT "store_notices_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_notices" ADD CONSTRAINT "store_notices_image_asset_id_media_assets_id_fk" FOREIGN KEY ("image_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "promo_pages_created_idx" ON "promo_pages" USING btree ("created_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "store_follows_id_uq" ON "store_follows" USING btree ("id");--> statement-breakpoint
CREATE INDEX "store_follows_store_active_idx" ON "store_follows" USING btree ("store_id","followed_at","id") WHERE "store_follows"."unfollowed_at" is null;--> statement-breakpoint
CREATE INDEX "store_notice_recipients_pending_idx" ON "store_notice_recipients" USING btree ("notice_id") WHERE "store_notice_recipients"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "store_notice_recipients_cap_idx" ON "store_notice_recipients" USING btree ("user_id","sent_at") WHERE "store_notice_recipients"."status" = 'sent';--> statement-breakpoint
CREATE INDEX "store_notices_store_idx" ON "store_notices" USING btree ("store_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "store_notices_quota_idx" ON "store_notices" USING btree ("store_id","push_day") WHERE "store_notices"."status" in ('scheduled', 'sending', 'sent');--> statement-breakpoint
CREATE INDEX "store_notices_page_idx" ON "store_notices" USING btree ("store_id","published_at") WHERE "store_notices"."removed_at" is null and "store_notices"."published_at" is not null;--> statement-breakpoint
CREATE INDEX "store_notices_pending_idx" ON "store_notices" USING btree ("scheduled_for") WHERE "store_notices"."status" in ('scheduled', 'sending');