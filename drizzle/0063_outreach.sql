-- ============================================================================
-- 0063_outreach.sql
-- Adds: outreach (enrich a prospect, AI analysis, first mail + follow-ups)
--
-- Idempotent: the live database is kept in sync with drizzle-kit push, so
-- every statement tolerates objects that already exist.
-- ============================================================================

CREATE TABLE IF NOT EXISTS "outreach" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "prospect_id" uuid NOT NULL REFERENCES "prospects"("id") ON DELETE cascade,
  "contact_id" uuid REFERENCES "contacts"("id") ON DELETE set null,
  "status" text DEFAULT 'enriched' NOT NULL,
  "enrichment" jsonb,
  "enriched_at" timestamp with time zone,
  "analysis" jsonb,
  "score" integer,
  "sector" text,
  "analyzed_at" timestamp with time zone,
  "contact_name" text,
  "recipient_email" text,
  "salutation" text DEFAULT 'u' NOT NULL,
  "step" integer DEFAULT 0 NOT NULL,
  "subject" text,
  "body" text,
  "first_subject" text,
  "first_body" text,
  "first_sent_at" timestamp with time zone,
  "last_sent_at" timestamp with time zone,
  "next_follow_up_at" timestamp with time zone,
  "replied_at" timestamp with time zone,
  "opted_out_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "outreach_prospect_unique" ON "outreach" ("prospect_id");
CREATE INDEX IF NOT EXISTS "outreach_workspace_id_status_index" ON "outreach" ("workspace_id","status");

ALTER TABLE "outreach" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members all outreach" ON "outreach";
CREATE POLICY "members all outreach" ON "outreach"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));
