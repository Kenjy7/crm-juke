-- Lead + marketing columns on contacts. The marketing-consent pair is also
-- created by 0052_marketing_automation.sql, so every statement here is
-- guarded — whichever migration lands first wins and the other is a no-op.
DO $$ BEGIN
	CREATE TYPE "public"."lead_status" AS ENUM('new', 'contacted', 'qualified', 'unqualified', 'customer');
EXCEPTION WHEN duplicate_object THEN null;
END $$;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "marketing_opt_out_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "unsubscribe_token" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "lead_status" "lead_status";--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "lead_source" text;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "lead_form_id" uuid;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "lead_status_changed_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "contacts_workspace_id_lead_status_index" ON "contacts" USING btree ("workspace_id","lead_status");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "contacts_unsubscribe_token_unique" ON "contacts" USING btree ("unsubscribe_token");
