-- ============================================================================
-- 0069_outreach_tasks.sql
-- Adds: outreach_tasks — call/LinkedIn/recontact/review tasks (phase 5).
--
-- Idempotent: the live database is kept in sync with drizzle-kit push, so
-- every statement tolerates objects that already exist.
-- ============================================================================

CREATE TABLE IF NOT EXISTS "outreach_tasks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "contact_id" uuid REFERENCES "contacts"("id") ON DELETE cascade,
  "outreach_id" uuid REFERENCES "outreach"("id") ON DELETE cascade,
  "type" text NOT NULL,
  "status" text DEFAULT 'open' NOT NULL,
  "due_date" date NOT NULL,
  "note" text,
  "outcome" text,
  "assignee_id" uuid,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "outreach_tasks_workspace_id_status_due_date_index"
  ON "outreach_tasks" ("workspace_id","status","due_date");
CREATE INDEX IF NOT EXISTS "outreach_tasks_outreach_id_status_index"
  ON "outreach_tasks" ("outreach_id","status");

ALTER TABLE "outreach_tasks" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "members all outreach_tasks" ON "outreach_tasks";
CREATE POLICY "members all outreach_tasks" ON "outreach_tasks"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));
