-- ============================================================================
-- 0072_outreach_digest.sql
-- Adds: when the daily digest last went out (phase 8).
--
-- Idempotent: the live database is kept in sync with drizzle-kit push, so
-- every statement tolerates objects that already exist.
-- ============================================================================

ALTER TABLE "outreach_settings" ADD COLUMN IF NOT EXISTS "last_digest_at" timestamp with time zone;
