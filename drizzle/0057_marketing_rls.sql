-- ============================================================================
-- 0057_marketing_rls.sql
-- RLS for the marketing tables. Everything is workspace-scoped; the cron
-- sender and the public tracking / unsubscribe routes run with the service
-- role and bypass these policies.
-- ============================================================================

ALTER TABLE "segments"              ENABLE ROW LEVEL SECURITY;
ALTER TABLE "campaigns"             ENABLE ROW LEVEL SECURITY;
ALTER TABLE "campaign_recipients"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sequences"             ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sequence_steps"        ENABLE ROW LEVEL SECURITY;
ALTER TABLE "sequence_enrollments"  ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members all segments" ON "segments"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members all campaigns" ON "campaigns"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members all campaign_recipients" ON "campaign_recipients"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members all sequences" ON "sequences"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members all sequence_steps" ON "sequence_steps"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members all sequence_enrollments" ON "sequence_enrollments"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));
