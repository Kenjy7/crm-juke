-- ============================================================================
-- 0059_prospects.sql
-- Adds: prospect_searches + prospects (Google Maps / KBO lead scraper)
--
-- Idempotent: the live database is kept in sync with drizzle-kit push, so
-- every statement tolerates objects that already exist.
-- ============================================================================

CREATE TABLE IF NOT EXISTS "prospect_searches" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "name" text NOT NULL,
  "source" text NOT NULL,
  "config" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "auto_run" boolean DEFAULT true NOT NULL,
  "cursor" jsonb,
  "last_run_at" timestamp with time zone,
  "last_found_count" integer,
  "last_error" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "prospect_searches_workspace_id_index" ON "prospect_searches" ("workspace_id");

CREATE TABLE IF NOT EXISTS "prospects" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workspace_id" uuid NOT NULL REFERENCES "workspaces"("id") ON DELETE cascade,
  "search_id" uuid REFERENCES "prospect_searches"("id") ON DELETE set null,
  "source" text NOT NULL,
  "external_id" text NOT NULL,
  "name" text NOT NULL,
  "category" text,
  "website" text,
  "email" text,
  "phone" text,
  "vat_number" text,
  "founded_on" date,
  "maps_url" text,
  "status" text DEFAULT 'new' NOT NULL,
  "company_id" uuid REFERENCES "companies"("id") ON DELETE set null,
  "contact_id" uuid REFERENCES "contacts"("id") ON DELETE set null,
  "address_line1" text,
  "address_line2" text,
  "postal_code" text,
  "city" text,
  "country" char(2),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS "prospects_source_external_unique" ON "prospects" ("workspace_id","source","external_id");
CREATE INDEX IF NOT EXISTS "prospects_workspace_id_status_index" ON "prospects" ("workspace_id","status");

ALTER TABLE "prospect_searches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "prospects"         ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members all prospect_searches" ON "prospect_searches";
CREATE POLICY "members all prospect_searches" ON "prospect_searches"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "members all prospects" ON "prospects";
CREATE POLICY "members all prospects" ON "prospects"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

-- Why a prospect is one; copied to the company's notes when added.
ALTER TABLE "prospects" ADD COLUMN IF NOT EXISTS "notes" text;
