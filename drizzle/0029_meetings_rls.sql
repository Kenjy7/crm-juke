-- ============================================================================
-- 0029_meetings_rls.sql
-- Adds: RLS for meetings + meeting_attendees
-- ============================================================================

ALTER TABLE "meetings"          ENABLE ROW LEVEL SECURITY;
ALTER TABLE "meeting_attendees" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members all meetings" ON "meetings"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members all meeting_attendees" ON "meeting_attendees"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));
