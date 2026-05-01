-- ============================================================================
-- 0019_recurring_invoices_rls.sql
-- Adds: RLS policies for recurring_invoices + recurring_invoice_lines
-- ============================================================================

ALTER TABLE "recurring_invoices"      ENABLE ROW LEVEL SECURITY;
ALTER TABLE "recurring_invoice_lines" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members all recurring_invoices" ON "recurring_invoices"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members all recurring_invoice_lines" ON "recurring_invoice_lines"
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.recurring_invoices ri
      WHERE ri.id = recurring_invoice_lines.recurring_invoice_id
        AND public.is_workspace_member(ri.workspace_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.recurring_invoices ri
      WHERE ri.id = recurring_invoice_lines.recurring_invoice_id
        AND public.is_workspace_member(ri.workspace_id)
    )
  );
