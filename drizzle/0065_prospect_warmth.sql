-- ============================================================================
-- 0065_prospect_warmth.sql
-- Adds: the automatic warm check on prospects (score 0–100, the reasons,
-- when it ran), so the finder can put reachable, well-fitting businesses
-- with clear pain points on top.
--
-- Idempotent: safe to re-run in the SQL editor.
-- ============================================================================

ALTER TABLE "prospects" ADD COLUMN IF NOT EXISTS "warmth" integer;
ALTER TABLE "prospects" ADD COLUMN IF NOT EXISTS "warmth_reasons" jsonb;
ALTER TABLE "prospects" ADD COLUMN IF NOT EXISTS "qualified_at" timestamp with time zone;
CREATE INDEX IF NOT EXISTS "prospects_workspace_id_status_warmth_index"
  ON "prospects" ("workspace_id","status","warmth");
