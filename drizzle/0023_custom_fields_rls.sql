-- ============================================================================
-- 0023_custom_fields_rls.sql
-- Adds: RLS for custom_field_definitions
-- ============================================================================

ALTER TABLE "custom_field_definitions" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members all custom_field_definitions"
  ON "custom_field_definitions"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));
