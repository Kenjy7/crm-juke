-- ============================================================================
-- 0056_marketing_automation.sql
-- Adds: segments, campaigns + campaign_recipients, sequences + steps +
-- enrollments, and marketing consent columns on contacts.
--
-- Written by hand (not drizzle-kit) and idempotent, so it stays safe if the
-- migration has to be renumbered.
-- ============================================================================

DO $$ BEGIN
  CREATE TYPE "public"."segment_match" AS ENUM('all', 'any');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "public"."campaign_status" AS ENUM('draft', 'scheduled', 'sending', 'sent', 'paused', 'cancelled');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "public"."campaign_recipient_status" AS ENUM('pending', 'sent', 'failed', 'skipped');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE "public"."sequence_enrollment_status" AS ENUM('active', 'completed', 'stopped', 'failed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

--> statement-breakpoint

ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "marketing_opt_out_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN IF NOT EXISTS "unsubscribe_token" text;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "contacts_unsubscribe_token_unique" ON "contacts" USING btree ("unsubscribe_token");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "segments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL REFERENCES "public"."workspaces"("id") ON DELETE cascade,
	"name" text NOT NULL,
	"description" text,
	"match" "segment_match" DEFAULT 'all' NOT NULL,
	"rules" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "segments_workspace_id_index" ON "segments" USING btree ("workspace_id");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "segments_workspace_name_unique" ON "segments" USING btree ("workspace_id","name");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL REFERENCES "public"."workspaces"("id") ON DELETE cascade,
	"name" text NOT NULL,
	"subject" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"segment_id" uuid REFERENCES "public"."segments"("id") ON DELETE set null,
	"status" "campaign_status" DEFAULT 'draft' NOT NULL,
	"track_opens" boolean DEFAULT true NOT NULL,
	"track_clicks" boolean DEFAULT true NOT NULL,
	"scheduled_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"sender_user_id" uuid,
	"recipient_count" integer DEFAULT 0 NOT NULL,
	"sent_count" integer DEFAULT 0 NOT NULL,
	"failed_count" integer DEFAULT 0 NOT NULL,
	"open_count" integer DEFAULT 0 NOT NULL,
	"click_count" integer DEFAULT 0 NOT NULL,
	"unsubscribe_count" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "campaigns_workspace_id_created_at_index" ON "campaigns" USING btree ("workspace_id","created_at" DESC);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "campaigns_status_scheduled_at_index" ON "campaigns" USING btree ("status","scheduled_at");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "campaign_recipients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL REFERENCES "public"."workspaces"("id") ON DELETE cascade,
	"campaign_id" uuid NOT NULL REFERENCES "public"."campaigns"("id") ON DELETE cascade,
	"contact_id" uuid NOT NULL REFERENCES "public"."contacts"("id") ON DELETE cascade,
	"email" text NOT NULL,
	"status" "campaign_recipient_status" DEFAULT 'pending' NOT NULL,
	"sent_at" timestamp with time zone,
	"opened_at" timestamp with time zone,
	"open_count" integer DEFAULT 0 NOT NULL,
	"clicked_at" timestamp with time zone,
	"click_count" integer DEFAULT 0 NOT NULL,
	"unsubscribed_at" timestamp with time zone,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "campaign_recipients_campaign_contact_unique" ON "campaign_recipients" USING btree ("campaign_id","contact_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "campaign_recipients_campaign_id_status_index" ON "campaign_recipients" USING btree ("campaign_id","status");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "campaign_recipients_workspace_id_contact_id_index" ON "campaign_recipients" USING btree ("workspace_id","contact_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "sequences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL REFERENCES "public"."workspaces"("id") ON DELETE cascade,
	"name" text NOT NULL,
	"description" text,
	"segment_id" uuid REFERENCES "public"."segments"("id") ON DELETE set null,
	"auto_enroll" boolean DEFAULT false NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"stop_on_reply" boolean DEFAULT true NOT NULL,
	"stop_on_deal_won" boolean DEFAULT true NOT NULL,
	"sender_user_id" uuid,
	"enrolled_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sequences_workspace_id_index" ON "sequences" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sequences_workspace_id_enabled_index" ON "sequences" USING btree ("workspace_id","enabled");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "sequence_steps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL REFERENCES "public"."workspaces"("id") ON DELETE cascade,
	"sequence_id" uuid NOT NULL REFERENCES "public"."sequences"("id") ON DELETE cascade,
	"position" integer DEFAULT 0 NOT NULL,
	"wait_days" integer DEFAULT 0 NOT NULL,
	"subject" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sequence_steps_sequence_id_position_index" ON "sequence_steps" USING btree ("sequence_id","position");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sequence_steps_workspace_id_index" ON "sequence_steps" USING btree ("workspace_id");--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "sequence_enrollments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL REFERENCES "public"."workspaces"("id") ON DELETE cascade,
	"sequence_id" uuid NOT NULL REFERENCES "public"."sequences"("id") ON DELETE cascade,
	"contact_id" uuid NOT NULL REFERENCES "public"."contacts"("id") ON DELETE cascade,
	"status" "sequence_enrollment_status" DEFAULT 'active' NOT NULL,
	"current_step" integer DEFAULT 0 NOT NULL,
	"next_run_at" timestamp with time zone,
	"last_sent_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"stop_reason" text,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "sequence_enrollments_sequence_contact_unique" ON "sequence_enrollments" USING btree ("sequence_id","contact_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sequence_enrollments_status_next_run_at_index" ON "sequence_enrollments" USING btree ("status","next_run_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "sequence_enrollments_workspace_id_contact_id_index" ON "sequence_enrollments" USING btree ("workspace_id","contact_id");
