-- ============================================================================
-- 0071_outreach_booking.sql
-- Adds: booking link on the outreach settings (phase 6).
--
-- Idempotent: the live database is kept in sync with drizzle-kit push, so
-- every statement tolerates objects that already exist.
-- ============================================================================

ALTER TABLE "outreach_settings" ADD COLUMN IF NOT EXISTS "booking_url" text;
