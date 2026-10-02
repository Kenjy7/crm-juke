-- ============================================================================
-- 0068_outreach_lead_filters.sql
-- Adds: the lead filters every cold outreach mail passes (send-rules.ts)
--   - outreach_settings.regions: the provinces outreach may mail
--   - outreach.consent_email / consent_at: a person agreed to be mailed at
--     that address, which lets cold mail go to a personal address
-- The SME check reads companies.employees; no new column for that.
--
-- Idempotent: the live database is kept in sync with drizzle-kit push, so
-- every statement tolerates objects that already exist.
-- ============================================================================

ALTER TABLE "outreach_settings"
  ADD COLUMN IF NOT EXISTS "regions" text[] DEFAULT '{vlaams_brabant,limburg}'::text[] NOT NULL;

ALTER TABLE "outreach" ADD COLUMN IF NOT EXISTS "consent_email" text;
ALTER TABLE "outreach" ADD COLUMN IF NOT EXISTS "consent_at" timestamp with time zone;
