-- ============================================================================
-- 0008_workspace_members_function.sql
-- Adds: SECURITY DEFINER function to list workspace members with their email
-- from auth.users. Caller must be a member of the workspace.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.list_workspace_members(ws uuid)
RETURNS TABLE (
  user_id uuid,
  email text,
  role public.workspace_member_role,
  joined_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    m.user_id,
    u.email::text AS email,
    m.role,
    m.created_at AS joined_at
  FROM public.workspace_members m
  JOIN auth.users u ON u.id = m.user_id
  WHERE m.workspace_id = ws
    AND public.is_workspace_member(ws)
  ORDER BY m.created_at ASC;
$$;

GRANT EXECUTE ON FUNCTION public.list_workspace_members(uuid) TO authenticated;
