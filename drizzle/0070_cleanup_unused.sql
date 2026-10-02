-- ============================================================================
-- 0070_cleanup_unused.sql
-- Removes what nothing uses anymore (all empty on 2026-10-02):
--   - workspace_subscriptions + its enums: SaaS billing, dropped 2026-09-19
--   - workspaces.stripe_account_id / stripe_publishable_key: never read;
--     invoice payments use the Stripe keys from the environment
--   - enums webhook_event and lead_form_field: no column uses them, the code
--     keeps its own lists
--
-- Idempotent: safe to re-run.
-- ============================================================================

DROP TABLE IF EXISTS "workspace_subscriptions";
DROP TYPE IF EXISTS "subscription_tier";
DROP TYPE IF EXISTS "subscription_lifecycle";

ALTER TABLE "workspaces" DROP COLUMN IF EXISTS "stripe_account_id";
ALTER TABLE "workspaces" DROP COLUMN IF EXISTS "stripe_publishable_key";

DROP TYPE IF EXISTS "webhook_event";
DROP TYPE IF EXISTS "lead_form_field";
