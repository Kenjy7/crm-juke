ALTER TABLE "deals" ADD COLUMN "close_reason" text;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "close_note" text;--> statement-breakpoint
ALTER TABLE "deals" ADD COLUMN "closed_at" timestamp with time zone;