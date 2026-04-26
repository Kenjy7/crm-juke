-- ============================================================================
-- 0003_quote_rls.sql
-- Adds: RLS policies for quotes + quote_lines
-- ============================================================================

ALTER TABLE "quotes"      ENABLE ROW LEVEL SECURITY;
ALTER TABLE "quote_lines" ENABLE ROW LEVEL SECURITY;

-- quotes: workspace-scoped, full CRUD for any member.
CREATE POLICY "members all quotes" ON "quotes"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

-- quote_lines: gated through their parent quote's workspace.
CREATE POLICY "members all quote_lines" ON "quote_lines"
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.quotes q
      WHERE q.id = quote_lines.quote_id
        AND public.is_workspace_member(q.workspace_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.quotes q
      WHERE q.id = quote_lines.quote_id
        AND public.is_workspace_member(q.workspace_id)
    )
  );
