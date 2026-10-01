-- ============================================================================
-- 0062_prospect_feedback.sql
-- Adds: dismiss reason + note + review time on prospects, so the lead
-- finder can learn which prospects you skip and why.
--
-- Idempotent: safe to re-run in the SQL editor.
-- ============================================================================

ALTER TABLE "prospects" ADD COLUMN IF NOT EXISTS "dismiss_reason" text;
ALTER TABLE "prospects" ADD COLUMN IF NOT EXISTS "dismiss_note" text;
ALTER TABLE "prospects" ADD COLUMN IF NOT EXISTS "reviewed_at" timestamp with time zone;
