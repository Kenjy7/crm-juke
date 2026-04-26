-- ============================================================================
-- 0005_saved_views_rls.sql
-- FK to auth.users + RLS policies for saved_views (per-user, workspace-scoped)
-- ============================================================================

ALTER TABLE "saved_views"
  ADD CONSTRAINT "saved_views_user_id_fk"
  FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE "saved_views" ENABLE ROW LEVEL SECURITY;

-- Each user can only read/write their own saved views, and only inside
-- workspaces they belong to.
CREATE POLICY "self select saved_views" ON "saved_views"
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND public.is_workspace_member(workspace_id)
  );

CREATE POLICY "self insert saved_views" ON "saved_views"
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND public.is_workspace_member(workspace_id)
  );

CREATE POLICY "self delete saved_views" ON "saved_views"
  FOR DELETE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND public.is_workspace_member(workspace_id)
  );
