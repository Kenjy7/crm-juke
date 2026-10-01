-- ============================================================================
-- 0061_workspace_scoping.sql
-- Pentest follow-up, part 2. Run AFTER 0060_security_hardening.sql.
--
--   1. Active-workspace scoping. The app sets `app.workspace_id` on every
--      RLS transaction (lib/db withRLS). When set, the membership helpers
--      only accept that workspace, so users in several workspaces never
--      read or write across them. When unset (PostgREST / browser), the
--      helpers behave as before: the setting can only narrow access.
--   2. Workspace configuration (automations, custom fields, pipelines,
--      lead forms) is writable by owners/admins only.
--   3. References between rows must stay inside one workspace: a quote in
--      workspace A can no longer point at a contact of workspace B, and
--      assignees/owners must be members of the row's workspace.
--
-- Written by hand and idempotent: safe to re-run in the SQL editor.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Active-workspace scoping
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.active_workspace_matches(ws uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(
    NULLIF(current_setting('app.workspace_id', true), '')::uuid = ws,
    true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_member(ws uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.active_workspace_matches(ws) AND EXISTS (
    SELECT 1
    FROM public.workspace_members
    WHERE workspace_id = ws
      AND user_id = (SELECT auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_writer(ws uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.active_workspace_matches(ws) AND EXISTS (
    SELECT 1
    FROM public.workspace_members
    WHERE workspace_id = ws
      AND user_id = (SELECT auth.uid())
      AND role IN ('owner', 'admin', 'member')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_admin(ws uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.active_workspace_matches(ws) AND EXISTS (
    SELECT 1
    FROM public.workspace_members
    WHERE workspace_id = ws
      AND user_id = (SELECT auth.uid())
      AND role IN ('owner', 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.is_workspace_owner(ws uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT public.active_workspace_matches(ws) AND EXISTS (
    SELECT 1
    FROM public.workspace_members
    WHERE workspace_id = ws
      AND user_id = (SELECT auth.uid())
      AND role = 'owner'
  );
$$;

REVOKE EXECUTE ON FUNCTION public.active_workspace_matches(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.active_workspace_matches(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. Configuration tables: everyone reads, owners/admins write.
-- ----------------------------------------------------------------------------

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'automations', 'custom_field_definitions', 'pipelines',
    'pipeline_stages', 'lead_forms'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'members all ' || t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'writers insert ' || t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'writers update ' || t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'writers delete ' || t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'admins insert ' || t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'admins update ' || t, t);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'admins delete ' || t, t);

    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR INSERT TO authenticated
         WITH CHECK (public.is_workspace_admin(workspace_id))',
      'admins insert ' || t, t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR UPDATE TO authenticated
         USING (public.is_workspace_admin(workspace_id))
         WITH CHECK (public.is_workspace_admin(workspace_id))',
      'admins update ' || t, t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR DELETE TO authenticated
         USING (public.is_workspace_admin(workspace_id))',
      'admins delete ' || t, t);
  END LOOP;
END $$;

-- ----------------------------------------------------------------------------
-- 3. Same-workspace references
-- ----------------------------------------------------------------------------

-- Trigger args come in pairs: <column>, <table>. The referenced row must
-- have the same workspace_id. The pseudo-table 'workspace_members' means
-- "this user id must be a member of the row's workspace". Unchanged
-- references are not re-checked on UPDATE, so pre-existing rows keep
-- working. SECURITY DEFINER: the check must see the real rows, not just
-- the caller's RLS view of them.
CREATE OR REPLACE FUNCTION public.enforce_same_workspace()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  i int;
  col text;
  tbl text;
  val uuid;
  old_val uuid;
  ok boolean;
BEGIN
  FOR i IN 0 .. TG_NARGS - 1 BY 2 LOOP
    col := TG_ARGV[i];
    tbl := TG_ARGV[i + 1];
    EXECUTE format('SELECT ($1).%I::uuid', col) INTO val USING NEW;
    CONTINUE WHEN val IS NULL;

    IF TG_OP = 'UPDATE' THEN
      EXECUTE format('SELECT ($1).%I::uuid', col) INTO old_val USING OLD;
      CONTINUE WHEN old_val IS NOT DISTINCT FROM val
                AND OLD.workspace_id IS NOT DISTINCT FROM NEW.workspace_id;
    END IF;

    IF tbl = 'workspace_members' THEN
      SELECT EXISTS (
        SELECT 1 FROM public.workspace_members
        WHERE user_id = val AND workspace_id = NEW.workspace_id
      ) INTO ok;
    ELSE
      EXECUTE format(
        'SELECT EXISTS (SELECT 1 FROM public.%I WHERE id = $1 AND workspace_id = $2)',
        tbl
      ) INTO ok USING val, NEW.workspace_id;
    END IF;

    IF NOT ok THEN
      RAISE EXCEPTION 'Cross-workspace reference rejected: %.%', TG_TABLE_NAME, col
        USING ERRCODE = 'foreign_key_violation';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

-- Polymorphic (entity, entity_id) pairs on tag_assignments / attachments.
CREATE OR REPLACE FUNCTION public.enforce_entity_workspace()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  tbl text;
  ok boolean;
BEGIN
  IF TG_OP = 'UPDATE'
     AND OLD.entity::text = NEW.entity::text
     AND OLD.entity_id = NEW.entity_id
     AND OLD.workspace_id = NEW.workspace_id THEN
    RETURN NEW;
  END IF;

  tbl := CASE NEW.entity::text
    WHEN 'company' THEN 'companies'
    WHEN 'contact' THEN 'contacts'
    WHEN 'deal' THEN 'deals'
    WHEN 'quote' THEN 'quotes'
    WHEN 'invoice' THEN 'invoices'
  END;
  IF tbl IS NULL THEN
    RAISE EXCEPTION 'Unknown entity type %', NEW.entity;
  END IF;

  EXECUTE format(
    'SELECT EXISTS (SELECT 1 FROM public.%I WHERE id = $1 AND workspace_id = $2)',
    tbl
  ) INTO ok USING NEW.entity_id, NEW.workspace_id;

  IF NOT ok THEN
    RAISE EXCEPTION 'Cross-workspace reference rejected: %.entity_id', TG_TABLE_NAME
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_same_workspace() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_entity_workspace() FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('contacts',             ARRAY['company_id','companies', 'lead_form_id','lead_forms']),
      ('deals',                ARRAY['contact_id','contacts', 'company_id','companies',
                                     'pipeline_id','pipelines', 'stage_id','pipeline_stages',
                                     'owner_id','workspace_members']),
      ('tasks',                ARRAY['contact_id','contacts', 'company_id','companies',
                                     'deal_id','deals', 'assignee_id','workspace_members']),
      ('notes',                ARRAY['contact_id','contacts', 'company_id','companies', 'deal_id','deals']),
      ('quotes',               ARRAY['company_id','companies', 'contact_id','contacts', 'deal_id','deals']),
      ('invoices',             ARRAY['company_id','companies', 'contact_id','contacts', 'deal_id','deals',
                                     'quote_id','quotes', 'recurring_invoice_id','recurring_invoices']),
      ('recurring_invoices',   ARRAY['company_id','companies', 'contact_id','contacts', 'deal_id','deals']),
      ('time_entries',         ARRAY['deal_id','deals', 'invoice_id','invoices']),
      ('tag_assignments',      ARRAY['tag_id','tags']),
      ('lead_forms',           ARRAY['default_pipeline_id','pipelines', 'default_stage_id','pipeline_stages']),
      ('lead_submissions',     ARRAY['form_id','lead_forms', 'contact_id','contacts',
                                     'company_id','companies', 'deal_id','deals']),
      ('prospects',            ARRAY['search_id','prospect_searches', 'company_id','companies',
                                     'contact_id','contacts']),
      ('meetings',             ARRAY['contact_id','contacts', 'company_id','companies', 'deal_id','deals',
                                     'organizer_id','workspace_members']),
      ('meeting_attendees',    ARRAY['meeting_id','meetings', 'contact_id','contacts']),
      ('pipeline_stages',      ARRAY['pipeline_id','pipelines']),
      ('email_messages',       ARRAY['contact_id','contacts', 'company_id','companies', 'deal_id','deals',
                                     'mail_account_id','mail_accounts']),
      ('tickets',              ARRAY['contact_id','contacts', 'company_id','companies', 'deal_id','deals',
                                     'source_email_id','email_messages',
                                     'assignee_id','workspace_members']),
      ('ticket_messages',      ARRAY['ticket_id','tickets', 'author_contact_id','contacts',
                                     'email_message_id','email_messages']),
      ('campaigns',            ARRAY['segment_id','segments', 'sender_user_id','workspace_members']),
      ('campaign_recipients',  ARRAY['campaign_id','campaigns', 'contact_id','contacts']),
      ('sequences',            ARRAY['segment_id','segments', 'sender_user_id','workspace_members']),
      ('sequence_steps',       ARRAY['sequence_id','sequences']),
      ('sequence_enrollments', ARRAY['sequence_id','sequences', 'contact_id','contacts'])
    ) AS v(tbl, args)
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS enforce_same_workspace ON public.%I', r.tbl);
    EXECUTE format(
      'CREATE TRIGGER enforce_same_workspace BEFORE INSERT OR UPDATE ON public.%I
         FOR EACH ROW EXECUTE FUNCTION public.enforce_same_workspace(%s)',
      r.tbl,
      (SELECT string_agg(quote_literal(a), ', ') FROM unnest(r.args) AS a)
    );
  END LOOP;
END $$;

DROP TRIGGER IF EXISTS enforce_entity_workspace ON public.tag_assignments;
CREATE TRIGGER enforce_entity_workspace BEFORE INSERT OR UPDATE ON public.tag_assignments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_entity_workspace();

DROP TRIGGER IF EXISTS enforce_entity_workspace ON public.attachments;
CREATE TRIGGER enforce_entity_workspace BEFORE INSERT OR UPDATE ON public.attachments
  FOR EACH ROW EXECUTE FUNCTION public.enforce_entity_workspace();
