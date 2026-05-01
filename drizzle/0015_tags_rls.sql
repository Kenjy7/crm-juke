-- ============================================================================
-- 0015_tags_rls.sql
-- RLS policies for tags + tag_assignments (workspace-scoped).
-- ============================================================================

ALTER TABLE "tags"             ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tag_assignments"  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members all tags" ON "tags"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members all tag_assignments" ON "tag_assignments"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));
