-- ============================================================================
-- 0060_security_hardening.sql
-- Pentest follow-up. Supabase exposes every public table to the browser via
-- PostgREST, so RLS — not the Next.js action layer — is the real boundary.
--
--   1. Viewers are read-only at the database level too (was app-only).
--   2. API keys + webhook endpoints: owner/admin only (a viewer could mint a
--      write-scoped API key or exfiltrate data through a webhook).
--   3. Invites: token only visible to admins, can't invite as owner, accept
--      is bound to the invited email address.
--   4. Admins can no longer remove owners/admins; the last owner can't be
--      demoted (only deletion was guarded).
--   5. mail_accounts / external_calendars can't be moved to a workspace the
--      user isn't a member of.
--   6. attachments.storage_path must live under its own workspace prefix.
--   7. Helper functions not executable by anon.
--
-- Written by hand and idempotent: safe to re-run in the SQL editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Helpers
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_workspace_writer(ws uuid)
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
      AND role IN ('owner', 'admin', 'member')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_owner(ws uuid)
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
      AND role = 'owner'
  );
$$;

REVOKE EXECUTE ON FUNCTION
  public.is_workspace_member(uuid),
  public.is_workspace_admin(uuid),
  public.is_workspace_writer(uuid),
  public.is_workspace_owner(uuid),
  public.list_workspace_members(uuid),
  public.accept_workspace_invite(text)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.is_workspace_member(uuid),
  public.is_workspace_admin(uuid),
  public.is_workspace_writer(uuid),
  public.is_workspace_owner(uuid),
  public.list_workspace_members(uuid),
  public.accept_workspace_invite(text)
TO authenticated;

-- ----------------------------------------------------------------------------
-- 1. Split "members all <table>" into member-read / writer-write.
-- ----------------------------------------------------------------------------

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'companies', 'contacts', 'deals', 'tasks', 'notes', 'quotes', 'invoices',
    'time_entries', 'tags', 'tag_assignments', 'recurring_invoices',
    'email_messages', 'custom_field_definitions', 'pipelines',
    'pipeline_stages', 'attachments', 'meetings', 'meeting_attendees',
    'automations', 'lead_forms', 'lead_submissions', 'line_item_templates',
    'tickets', 'ticket_messages', 'kb_articles', 'segments', 'campaigns',
    'campaign_recipients', 'sequences', 'sequence_steps',
    'sequence_enrollments', 'prospect_searches', 'prospects'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'members all ' || t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'members select ' || t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'writers insert ' || t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'writers update ' || t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'writers delete ' || t, t);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated
         USING (public.is_workspace_member(workspace_id))',
      'members select ' || t, t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated
         WITH CHECK (public.is_workspace_writer(workspace_id))',
      'writers insert ' || t, t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated
         USING (public.is_workspace_writer(workspace_id))
         WITH CHECK (public.is_workspace_writer(workspace_id))',
      'writers update ' || t, t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated
         USING (public.is_workspace_writer(workspace_id))',
      'writers delete ' || t, t);
  END LOOP;
END $$;

-- Line tables are gated through their parent document.
DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('quote_lines', 'quotes', 'quote_id'),
      ('invoice_lines', 'invoices', 'invoice_id'),
      ('recurring_invoice_lines', 'recurring_invoices', 'recurring_invoice_id')
    ) AS v(child, parent, fk)
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'members all ' || r.child, r.child);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'members select ' || r.child, r.child);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'writers write ' || r.child, r.child);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated
         USING (EXISTS (SELECT 1 FROM public.%I p
                        WHERE p.id = %I.%I AND public.is_workspace_member(p.workspace_id)))',
      'members select ' || r.child, r.child, r.parent, r.child, r.fk);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
         USING (EXISTS (SELECT 1 FROM public.%I p
                        WHERE p.id = %I.%I AND public.is_workspace_writer(p.workspace_id)))
         WITH CHECK (EXISTS (SELECT 1 FROM public.%I p
                        WHERE p.id = %I.%I AND public.is_workspace_writer(p.workspace_id)))',
      'writers write ' || r.child, r.child,
      r.parent, r.child, r.fk,
      r.parent, r.child, r.fk);
  END LOOP;
END $$;

-- Append-only logs: only writers may insert (viewers could forge entries).
DROP POLICY IF EXISTS "members insert activities" ON "activities";
CREATE POLICY "members insert activities" ON "activities"
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_workspace_writer(workspace_id)
    AND (actor_id = (SELECT auth.uid()) OR actor_id IS NULL)
  );

DROP POLICY IF EXISTS "members insert automation_runs" ON "automation_runs";
CREATE POLICY "members insert automation_runs" ON "automation_runs"
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_writer(workspace_id));

DROP POLICY IF EXISTS "members insert webhook_deliveries" ON "webhook_deliveries";
CREATE POLICY "members insert webhook_deliveries" ON "webhook_deliveries"
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_writer(workspace_id));

DROP POLICY IF EXISTS "insert workspace notifications" ON "notifications";
CREATE POLICY "insert workspace notifications" ON "notifications"
  FOR INSERT TO authenticated
  WITH CHECK (public.is_workspace_writer(workspace_id));

-- ----------------------------------------------------------------------------
-- 2. API keys + webhook endpoints: owner/admin only.
-- ----------------------------------------------------------------------------

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['api_keys', 'webhook_endpoints'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'members all ' || t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'admins all ' || t, t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
         USING (public.is_workspace_admin(workspace_id))
         WITH CHECK (public.is_workspace_admin(workspace_id))',
      'admins all ' || t, t);
  END LOOP;
END $$;

-- Outgoing webhooks must be https.
DO $$ BEGIN
  ALTER TABLE "webhook_endpoints"
    ADD CONSTRAINT "webhook_endpoints_https" CHECK (url ~* '^https://') NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ----------------------------------------------------------------------------
-- 3. Invites
-- ----------------------------------------------------------------------------

DROP POLICY IF EXISTS "members select workspace_invites" ON "workspace_invites";
DROP POLICY IF EXISTS "admins select workspace_invites" ON "workspace_invites";
CREATE POLICY "admins select workspace_invites" ON "workspace_invites"
  FOR SELECT TO authenticated
  USING (public.is_workspace_admin(workspace_id));

-- The app refreshes role/expiry of a pending invite; keep that admin-only
-- and never allow an owner invite.
DROP POLICY IF EXISTS "admins update workspace_invites" ON "workspace_invites";
CREATE POLICY "admins update workspace_invites" ON "workspace_invites"
  FOR UPDATE TO authenticated
  USING (public.is_workspace_admin(workspace_id))
  WITH CHECK (public.is_workspace_admin(workspace_id) AND role <> 'owner');

DROP POLICY IF EXISTS "admins insert workspace_invites" ON "workspace_invites";
CREATE POLICY "admins insert workspace_invites" ON "workspace_invites"
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_workspace_admin(workspace_id)
    AND invited_by_user_id = (SELECT auth.uid())
    AND role <> 'owner'
  );

CREATE OR REPLACE FUNCTION public.accept_workspace_invite(invite_token text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  invite_row public.workspace_invites%ROWTYPE;
  current_user_id uuid;
  current_email text;
BEGIN
  current_user_id := (SELECT auth.uid());
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  SELECT lower(u.email) INTO current_email
    FROM auth.users u
    WHERE u.id = current_user_id;

  SELECT * INTO invite_row
    FROM public.workspace_invites
    WHERE token = invite_token
      AND accepted_at IS NULL
      AND expires_at > now()
    LIMIT 1;

  IF invite_row.id IS NULL THEN
    RAISE EXCEPTION 'Invite is invalid, expired, or already accepted';
  END IF;

  IF current_email IS NULL OR lower(invite_row.email) <> current_email THEN
    RAISE EXCEPTION 'This invite was sent to a different email address';
  END IF;

  IF invite_row.role = 'owner' THEN
    RAISE EXCEPTION 'Invite is invalid, expired, or already accepted';
  END IF;

  INSERT INTO public.workspace_members (workspace_id, user_id, role)
  VALUES (invite_row.workspace_id, current_user_id, invite_row.role)
  ON CONFLICT (workspace_id, user_id) DO NOTHING;

  UPDATE public.workspace_invites
    SET accepted_at = now()
    WHERE id = invite_row.id;

  RETURN invite_row.workspace_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.accept_workspace_invite(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_workspace_invite(text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Membership changes
-- ----------------------------------------------------------------------------

-- Owners can remove anyone, admins only members/viewers, everyone can leave.
DROP POLICY IF EXISTS "admins or self delete workspace_members" ON "workspace_members";
DROP POLICY IF EXISTS "delete workspace_members" ON "workspace_members";
CREATE POLICY "delete workspace_members" ON "workspace_members"
  FOR DELETE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR public.is_workspace_owner(workspace_id)
    OR (public.is_workspace_admin(workspace_id) AND role IN ('member', 'viewer'))
  );

-- Guard the last owner against deletion AND demotion, and pin user_id /
-- workspace_id so an owner UPDATE can't graft arbitrary users in.
CREATE OR REPLACE FUNCTION public.prevent_orphan_workspace()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND (NEW.user_id <> OLD.user_id OR NEW.workspace_id <> OLD.workspace_id) THEN
    RAISE EXCEPTION 'workspace_members.user_id and workspace_id are immutable';
  END IF;

  IF OLD.role = 'owner' AND (TG_OP = 'DELETE' OR NEW.role <> 'owner') THEN
    IF (
      SELECT count(*) FROM public.workspace_members
      WHERE workspace_id = OLD.workspace_id AND role = 'owner'
    ) <= 1 THEN
      RAISE EXCEPTION 'Cannot remove the last owner of the workspace';
    END IF;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS prevent_orphan_workspace_trigger ON public.workspace_members;
CREATE TRIGGER prevent_orphan_workspace_trigger
  BEFORE DELETE OR UPDATE ON public.workspace_members
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_orphan_workspace();

-- ----------------------------------------------------------------------------
-- 5. Per-user rows can't be moved into a foreign workspace.
-- ----------------------------------------------------------------------------

DROP POLICY IF EXISTS "owner update mail_accounts" ON "mail_accounts";
CREATE POLICY "owner update mail_accounts" ON "mail_accounts"
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_workspace_member(workspace_id))
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_workspace_member(workspace_id));

DROP POLICY IF EXISTS "owner update external_calendars" ON "external_calendars";
CREATE POLICY "owner update external_calendars" ON "external_calendars"
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_workspace_member(workspace_id))
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_workspace_member(workspace_id));

-- ----------------------------------------------------------------------------
-- 6. Attachments must point inside their own workspace folder — the service
--    role signs/deletes whatever path is stored here.
-- ----------------------------------------------------------------------------

DO $$ BEGIN
  ALTER TABLE "attachments"
    ADD CONSTRAINT "attachments_path_in_workspace"
    CHECK (
      storage_path LIKE workspace_id::text || '/%'
      AND storage_path NOT LIKE '%..%'
    ) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
