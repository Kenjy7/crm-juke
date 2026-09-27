-- ============================================================================
-- 0055_customer_service_rls.sql
-- Adds: RLS for tickets + ticket_messages + kb_articles
--
-- Policies are dropped first so the file can be replayed against a database
-- where they were already created by hand or by an earlier run.
-- ============================================================================

ALTER TABLE "tickets"         ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ticket_messages" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "kb_articles"     ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members all tickets" ON "tickets";
CREATE POLICY "members all tickets" ON "tickets"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "members all ticket_messages" ON "ticket_messages";
CREATE POLICY "members all ticket_messages" ON "ticket_messages"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "members all kb_articles" ON "kb_articles";
CREATE POLICY "members all kb_articles" ON "kb_articles"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));
