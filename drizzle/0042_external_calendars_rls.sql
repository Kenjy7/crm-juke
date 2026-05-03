-- ============================================================================
-- 0042_external_calendars_rls.sql
-- FK to auth.users + RLS for external_calendars (workspace-scoped read,
-- per-user write).
-- ============================================================================

ALTER TABLE "external_calendars"
  ADD CONSTRAINT "external_calendars_user_id_fk"
  FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE "external_calendars" ENABLE ROW LEVEL SECURITY;

-- Any workspace member can SEE all feeds in the workspace — that's the
-- whole point of a shared team calendar.
CREATE POLICY "members select external_calendars" ON "external_calendars"
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id));

-- Only the owner of a feed can mutate it.
CREATE POLICY "owner insert external_calendars" ON "external_calendars"
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND public.is_workspace_member(workspace_id)
  );

CREATE POLICY "owner update external_calendars" ON "external_calendars"
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "owner delete external_calendars" ON "external_calendars"
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));
