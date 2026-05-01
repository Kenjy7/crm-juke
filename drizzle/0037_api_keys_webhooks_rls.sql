-- ============================================================================
-- 0037_api_keys_webhooks_rls.sql
-- Adds: RLS for api_keys, webhook_endpoints, webhook_deliveries
-- ============================================================================

ALTER TABLE "api_keys"           ENABLE ROW LEVEL SECURITY;
ALTER TABLE "webhook_endpoints"  ENABLE ROW LEVEL SECURITY;
ALTER TABLE "webhook_deliveries" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members all api_keys" ON "api_keys"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members all webhook_endpoints" ON "webhook_endpoints"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members select webhook_deliveries" ON "webhook_deliveries"
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id));

CREATE POLICY "members insert webhook_deliveries" ON "webhook_deliveries"
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_member(workspace_id));
