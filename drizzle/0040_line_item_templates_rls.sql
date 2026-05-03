-- ============================================================================
-- 0040_line_item_templates_rls.sql
-- RLS for line_item_templates — workspace-scoped CRUD for any member.
-- ============================================================================

ALTER TABLE "line_item_templates" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members all line_item_templates" ON "line_item_templates"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));
