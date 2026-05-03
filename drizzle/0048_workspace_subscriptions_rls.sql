-- ============================================================================
-- 0048_workspace_subscriptions_rls.sql
-- RLS for workspace_subscriptions:
--   - Members can SEE their workspace's subscription (so the billing page
--     can show "you're on Pro").
--   - Mutations only happen via the service-role webhook handler, never
--     from a user session — so no INSERT/UPDATE/DELETE policies.
-- ============================================================================

ALTER TABLE "workspace_subscriptions" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members select workspace_subscriptions"
  ON "workspace_subscriptions"
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id));
