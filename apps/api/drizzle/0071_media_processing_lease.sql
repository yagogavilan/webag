SET LOCAL lock_timeout = '5s';--> statement-breakpoint
ALTER TABLE "media_assets" ADD COLUMN "processing_until" timestamp with time zone;
