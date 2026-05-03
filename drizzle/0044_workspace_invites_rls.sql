-- ============================================================================
-- 0044_workspace_invites_rls.sql
-- FK to auth.users + RLS for workspace_invites:
--   - Members can read pending invites in their workspace
--   - Only owners + admins can insert/delete
-- ============================================================================

ALTER TABLE "workspace_invites"
  ADD CONSTRAINT "workspace_invites_invited_by_user_id_fk"
  FOREIGN KEY ("invited_by_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;

ALTER TABLE "workspace_invites" ENABLE ROW LEVEL SECURITY;

-- Helper: is the current user an owner or admin of the workspace?
CREATE OR REPLACE FUNCTION public.is_workspace_admin(ws uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.workspace_members
    WHERE workspace_id = ws
      AND user_id = (SELECT auth.uid())
      AND role IN ('owner', 'admin')
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_workspace_admin(uuid) TO authenticated;

-- Members of the workspace can see pending invites (so the settings page
-- can list them). The token itself is treated as a secret — never echoed
-- back to anyone except the inviter (we set token columnar permission via
-- the action layer, not via column-level grants here).
CREATE POLICY "members select workspace_invites" ON "workspace_invites"
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id));

CREATE POLICY "admins insert workspace_invites" ON "workspace_invites"
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_workspace_admin(workspace_id)
    AND (invited_by_user_id = (SELECT auth.uid()) OR invited_by_user_id IS NULL)
  );

CREATE POLICY "admins delete workspace_invites" ON "workspace_invites"
  FOR DELETE TO authenticated
  USING (public.is_workspace_admin(workspace_id));

-- Acceptance happens via a SECURITY DEFINER function (defined below) that
-- can read+delete a single invite by its token regardless of session.
-- Direct UPDATE from authenticated users is not permitted.

CREATE OR REPLACE FUNCTION public.accept_workspace_invite(invite_token text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  invite_row public.workspace_invites%ROWTYPE;
  current_user_id uuid;
BEGIN
  current_user_id := (SELECT auth.uid());
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT * INTO invite_row
    FROM public.workspace_invites
    WHERE token = invite_token
      AND accepted_at IS NULL
      AND expires_at > now()
    LIMIT 1;

  IF invite_row.id IS NULL THEN
    RAISE EXCEPTION 'Invite is invalid, expired, or already accepted';
  END IF;

  -- Idempotent: if the user is already a member, just mark the invite
  -- accepted and return the workspace.
  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (invite_row.workspace_id, current_user_id, invite_row.role)
  ON CONFLICT (workspace_id, user_id) DO NOTHING;

  UPDATE public.workspace_invites
    SET accepted_at = now()
    WHERE id = invite_row.id;

  RETURN invite_row.workspace_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.accept_workspace_invite(text) TO authenticated;

-- ----------------------------------------------------------------------------
-- workspace_members: owners can change roles + remove members; members can
-- remove themselves (leave a workspace).
-- ----------------------------------------------------------------------------

CREATE POLICY "owners update workspace_members" ON "workspace_members"
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.workspace_members wm
      WHERE wm.workspace_id = workspace_members.workspace_id
        AND wm.user_id = (SELECT auth.uid())
        AND wm.role = 'owner'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspace_members wm
      WHERE wm.workspace_id = workspace_members.workspace_id
        AND wm.user_id = (SELECT auth.uid())
        AND wm.role = 'owner'
    )
  );

CREATE POLICY "admins or self delete workspace_members" ON "workspace_members"
  FOR DELETE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.is_workspace_admin(workspace_id)
  );

-- Block removal of the last owner of a workspace via a trigger so an admin
-- can't accidentally leave a workspace ownerless.
CREATE OR REPLACE FUNCTION public.prevent_orphan_workspace()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.role = 'owner' THEN
    IF (
      SELECT count(*) FROM public.workspace_members
      WHERE workspace_id = OLD.workspace_id AND role = 'owner'
    ) <= 1 THEN
      RAISE EXCEPTION 'Cannot remove the last owner of the workspace';
    END IF;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS prevent_orphan_workspace_trigger ON public.workspace_members;
CREATE TRIGGER prevent_orphan_workspace_trigger
  BEFORE DELETE ON public.workspace_members
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_orphan_workspace();
