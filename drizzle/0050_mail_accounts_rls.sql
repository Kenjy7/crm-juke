-- ============================================================================
-- 0050_mail_accounts_rls.sql
-- FK to auth.users + RLS for mail_accounts. A connected mailbox is private
-- to its owner: nobody else in the workspace can read its (encrypted)
-- tokens or sync state. The sync job runs with the service role.
-- ============================================================================

ALTER TABLE "mail_accounts"
  ADD CONSTRAINT "mail_accounts_user_id_fk"
  FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE "mail_accounts" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner select mail_accounts" ON "mail_accounts"
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY "owner insert mail_accounts" ON "mail_accounts"
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND public.is_workspace_member(workspace_id)
  );

CREATE POLICY "owner update mail_accounts" ON "mail_accounts"
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "owner delete mail_accounts" ON "mail_accounts"
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));
