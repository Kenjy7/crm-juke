-- ============================================================================
-- 0007_invoice_rls.sql
-- Adds: RLS policies for invoices + invoice_lines
-- ============================================================================

ALTER TABLE "invoices"       ENABLE ROW LEVEL SECURITY;
ALTER TABLE "invoice_lines"  ENABLE ROW LEVEL SECURITY;

-- invoices: workspace-scoped, full CRUD for any member.
CREATE POLICY "members all invoices" ON "invoices"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

-- invoice_lines: gated through their parent invoice's workspace.
CREATE POLICY "members all invoice_lines" ON "invoice_lines"
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.invoices i
      WHERE i.id = invoice_lines.invoice_id
        AND public.is_workspace_member(i.workspace_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.invoices i
      WHERE i.id = invoice_lines.invoice_id
        AND public.is_workspace_member(i.workspace_id)
    )
  );
