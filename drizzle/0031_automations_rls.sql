-- ============================================================================
-- 0031_automations_rls.sql
-- Adds: RLS for automations + automation_runs
-- ============================================================================

ALTER TABLE "automations"     ENABLE ROW LEVEL SECURITY;
ALTER TABLE "automation_runs" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members all automations" ON "automations"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members select automation_runs" ON "automation_runs"
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id));

CREATE POLICY "members insert automation_runs" ON "automation_runs"
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_member(workspace_id));
