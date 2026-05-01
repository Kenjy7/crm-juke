-- ============================================================================
-- 0021_email_messages_rls.sql
-- Adds: RLS policies for email_messages
-- ============================================================================

ALTER TABLE "email_messages" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members all email_messages" ON "email_messages"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));
