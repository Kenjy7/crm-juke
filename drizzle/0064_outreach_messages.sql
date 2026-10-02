-- ============================================================================
-- 0064_outreach_messages.sql
-- Adds: mail history + contact counter per lead (outreach follow-up, phase 1)
--   - outreach_messages: every contact moment, in and out, on any channel
--   - outreach.sequence_status + next action (next_follow_up_at becomes
--     next_action_at, with a type next to it)
--
-- Idempotent: the live database is kept in sync with drizzle-kit push, so
-- every statement tolerates objects that already exist.
-- ============================================================================

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'outreach' AND column_name = 'next_follow_up_at'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'outreach' AND column_name = 'next_action_at'
  ) THEN
    ALTER TABLE "outreach" RENAME COLUMN "next_follow_up_at" TO "next_action_at";
  END IF;
END $$;

ALTER TABLE "outreach" ADD COLUMN IF NOT EXISTS "next_action_at" timestamp with time zone;
ALTER TABLE "outreach" ADD COLUMN IF NOT EXISTS "next_action_type" text;
ALTER TABLE "outreach" ADD COLUMN IF NOT EXISTS "sequence_status" text DEFAULT 'not_started' NOT NULL;
CREATE INDEX IF NOT EXISTS "outreach_workspace_id_sequence_status_next_action_at_index"
  ON "outreach" ("workspace_id","sequence_status","next_action_at");

-- Rows from before this migration: derive the sequence from the status.
UPDATE "outreach" SET
  "sequence_status" = CASE
    WHEN "status" = 'replied' THEN 'answered'
    WHEN "status" = 'opted_out' THEN 'stopped'
    WHEN "status" = 'no_reply' THEN 'completed'
    WHEN "first_sent_at" IS NOT NULL THEN 'active'
    ELSE 'not_started'
  END,
  "next_action_type" = CASE WHEN "next_action_at" IS NOT NULL THEN 'follow_up' END
WHERE "sequence_status" = 'not_started';

CREATE TABLE IF NOT EXISTS "outreach_messages" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "contact_id" uuid REFERENCES "contacts"("id") ON DELETE cascade,
  "outreach_id" uuid REFERENCES "outreach"("id") ON DELETE set null,
  "direction" text NOT NULL,
  "channel" text DEFAULT 'email' NOT NULL,
  "status" text NOT NULL,
  "subject" text,
  "body" text,
  "message_id" text,
  "in_reply_to" text,
  "sent_at" timestamp with time zone,
  "step" integer,
  "category" text,
  "error" text,
  "email_message_id" uuid REFERENCES "email_messages"("id") ON DELETE set null,
  "user_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "outreach_messages_workspace_id_contact_id_sent_at_index"
  ON "outreach_messages" ("workspace_id","contact_id","sent_at");
CREATE INDEX IF NOT EXISTS "outreach_messages_outreach_id_sent_at_index"
  ON "outreach_messages" ("outreach_id","sent_at");
CREATE UNIQUE INDEX IF NOT EXISTS "outreach_messages_email_message_unique"
  ON "outreach_messages" ("email_message_id");
CREATE UNIQUE INDEX IF NOT EXISTS "outreach_messages_workspace_message_id_unique"
  ON "outreach_messages" ("workspace_id","message_id");

ALTER TABLE "outreach_messages" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members all outreach_messages" ON "outreach_messages";
CREATE POLICY "members all outreach_messages" ON "outreach_messages"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));
