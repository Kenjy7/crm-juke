-- ============================================================================
-- 0066_outreach_sending.sql
-- Adds: send queue support (outreach follow-up, phase 2)
--   - outreach_exclusions: addresses and domains outreach never mails
--   - outreach_settings: daily send limit + spacing between sends
-- outreach.status gains 'queued' and 'blocked', outreach_messages.status
-- gains 'sending'; both are text columns, so no DDL for that.
--
-- Idempotent: the live database is kept in sync with drizzle-kit push, so
-- every statement tolerates objects that already exist.
-- ============================================================================

CREATE TABLE IF NOT EXISTS "outreach_exclusions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "value" text NOT NULL,
  "reason" text DEFAULT 'manual' NOT NULL,
  "note" text,
  "created_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "outreach_exclusions_workspace_value_unique"
  ON "outreach_exclusions" ("workspace_id","value");

ALTER TABLE "outreach_exclusions" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members all outreach_exclusions" ON "outreach_exclusions";
CREATE POLICY "members all outreach_exclusions" ON "outreach_exclusions"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE TABLE IF NOT EXISTS "outreach_settings" (
  "workspace_id" uuid PRIMARY KEY NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "daily_limit" integer DEFAULT 10 NOT NULL,
  "next_send_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "outreach_settings" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members all outreach_settings" ON "outreach_settings";
CREATE POLICY "members all outreach_settings" ON "outreach_settings"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));
