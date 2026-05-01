-- ============================================================================
-- 0034_lead_forms_rls.sql
-- Adds: RLS for lead_forms + lead_submissions
-- ============================================================================

ALTER TABLE "lead_forms"       ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lead_submissions" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members all lead_forms" ON "lead_forms"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members all lead_submissions" ON "lead_submissions"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));
