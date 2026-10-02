-- ============================================================================
-- 0067_outreach_reply_notification.sql
-- Adds: notification type for an answer on an outreach mail (phase 4).
--
-- Idempotent: the live database is kept in sync with drizzle-kit push, so
-- every statement tolerates objects that already exist.
-- ============================================================================

ALTER TYPE "notification_type" ADD VALUE IF NOT EXISTS 'outreach_reply';
