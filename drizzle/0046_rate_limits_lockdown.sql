-- ============================================================================
-- 0046_rate_limits_lockdown.sql
-- Rate-limit counters are system-level state, not per-user data. Lock the
-- table down so authenticated sessions can't read or mutate it directly —
-- only the service-role `db` client (used by lib/rate-limit.ts) goes here.
-- ============================================================================

ALTER TABLE "rate_limits" ENABLE ROW LEVEL SECURITY;

-- No SELECT / INSERT / UPDATE / DELETE policies = deny everything for
-- authenticated and anon roles. The service role bypasses RLS by default.
