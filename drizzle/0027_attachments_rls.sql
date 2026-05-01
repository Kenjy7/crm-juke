-- ============================================================================
-- 0027_attachments_rls.sql
-- Adds: RLS for attachments
-- ============================================================================

ALTER TABLE "attachments" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members all attachments" ON "attachments"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));
