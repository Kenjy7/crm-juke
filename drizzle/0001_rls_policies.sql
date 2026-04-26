-- ============================================================================
-- 0001_rls_policies.sql
-- Adds: FK constraints to auth.users, role grants, RLS policies, signup trigger
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. FK constraints to auth.users (managed by Supabase, not Drizzle)
-- ----------------------------------------------------------------------------

ALTER TABLE "workspace_members"
  ADD CONSTRAINT "workspace_members_user_id_fk"
  FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE "tasks"
  ADD CONSTRAINT "tasks_assignee_id_fk"
  FOREIGN KEY ("assignee_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;

ALTER TABLE "notes"
  ADD CONSTRAINT "notes_created_by_id_fk"
  FOREIGN KEY ("created_by_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;

ALTER TABLE "activities"
  ADD CONSTRAINT "activities_actor_id_fk"
  FOREIGN KEY ("actor_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;

-- ----------------------------------------------------------------------------
-- 2. Schema + table grants for the authenticated role
--    Supabase ships authenticated / anon / service_role roles already.
-- ----------------------------------------------------------------------------

GRANT USAGE ON SCHEMA public TO authenticated, anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. Helper: is the current auth.uid() a member of this workspace?
--    SECURITY DEFINER + STABLE so it can be used inside RLS policies on
--    workspace_members itself without triggering recursive evaluation.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_workspace_member(ws uuid)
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
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_workspace_member(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Enable RLS on every public table
-- ----------------------------------------------------------------------------

ALTER TABLE "workspaces"          ENABLE ROW LEVEL SECURITY;
ALTER TABLE "workspace_members"   ENABLE ROW LEVEL SECURITY;
ALTER TABLE "companies"           ENABLE ROW LEVEL SECURITY;
ALTER TABLE "contacts"            ENABLE ROW LEVEL SECURITY;
ALTER TABLE "deals"               ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tasks"               ENABLE ROW LEVEL SECURITY;
ALTER TABLE "notes"               ENABLE ROW LEVEL SECURITY;
ALTER TABLE "activities"          ENABLE ROW LEVEL SECURITY;

-- ----------------------------------------------------------------------------
-- 5. Policies
-- ----------------------------------------------------------------------------

-- workspaces: members read; only owners modify
CREATE POLICY "members select workspaces" ON "workspaces"
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(id));

CREATE POLICY "owners update workspaces" ON "workspaces"
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.workspace_members
      WHERE workspace_id = workspaces.id
        AND user_id = (SELECT auth.uid())
        AND role = 'owner'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.workspace_members
      WHERE workspace_id = workspaces.id
        AND user_id = (SELECT auth.uid())
        AND role = 'owner'
    )
  );

-- workspace_members: members can see other members in their workspace
CREATE POLICY "members select workspace_members" ON "workspace_members"
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id));

-- (Phase 2 will add: invite/remove member policies for owners + admins)

-- Per-workspace data tables — full CRUD for any member.
CREATE POLICY "members all companies" ON "companies"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members all contacts" ON "contacts"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members all deals" ON "deals"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members all tasks" ON "tasks"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members all notes" ON "notes"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

-- activities: append-only audit log. Members can read & insert,
-- never update or delete. actor_id must be self or null.
CREATE POLICY "members select activities" ON "activities"
  FOR SELECT TO authenticated
  USING (public.is_workspace_member(workspace_id));

CREATE POLICY "members insert activities" ON "activities"
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_workspace_member(workspace_id)
    AND (actor_id = (SELECT auth.uid()) OR actor_id IS NULL)
  );

-- ----------------------------------------------------------------------------
-- 6. Auto-create personal workspace on signup
--    Pass workspace_name via supabase.auth.signUp({ options: { data: { workspace_name } } }).
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  new_workspace_id uuid;
  workspace_name text;
BEGIN
  workspace_name := COALESCE(
    NULLIF(NEW.raw_user_meta_data->>'workspace_name', ''),
    NULLIF(NEW.raw_user_meta_data->>'name', ''),
    split_part(NEW.email, '@', 1),
    'My workspace'
  );

  INSERT INTO public.workspaces (name)
  VALUES (workspace_name)
  RETURNING id INTO new_workspace_id;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (new_workspace_id, NEW.id, 'owner');

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();
