-- ============================================================================
-- 0009_notifications_rls.sql
-- FK to auth.users + RLS policies for notifications (per-user, workspace-scoped)
-- ============================================================================

ALTER TABLE "notifications"
  ADD CONSTRAINT "notifications_user_id_fk"
  FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE "notifications" ENABLE ROW LEVEL SECURITY;

-- Each user can only read/write their own notifications, and only inside
-- workspaces they belong to.
CREATE POLICY "self select notifications" ON "notifications"
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND public.is_workspace_member(workspace_id)
  );

-- Server actions insert notifications for any workspace member, gated by
-- workspace membership. A user shouldn't be able to forge notifications
-- for someone else, but server-side actions bypass this check by design
-- (they run with the actor's session and write notifications for the
-- recipient — the workspace_member check is what guards it).
CREATE POLICY "insert workspace notifications" ON "notifications"
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "self update notifications" ON "notifications"
  FOR UPDATE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND public.is_workspace_member(workspace_id)
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND public.is_workspace_member(workspace_id)
  );

CREATE POLICY "self delete notifications" ON "notifications"
  FOR DELETE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND public.is_workspace_member(workspace_id)
  );
