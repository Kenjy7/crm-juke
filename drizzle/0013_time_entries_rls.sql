-- ============================================================================
-- 0013_time_entries_rls.sql
-- FK to auth.users + RLS policies for time_entries (workspace-scoped).
-- ============================================================================

ALTER TABLE "time_entries"
  ADD CONSTRAINT "time_entries_user_id_fk"
  FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE "time_entries" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members all time_entries" ON "time_entries"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));
