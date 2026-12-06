-- ============================================================================
-- 0073_default_pipeline_and_workspace_delete.sql
--
-- 1. Every new workspace gets the default pipeline with its five standard
--    stages. Migration 0025 only seeded the workspaces that existed at the
--    time, so a workspace created later had no pipeline and its kanban board
--    stayed empty. Backfills any workspace that is still missing one.
--
-- 2. Deleting a whole workspace works again. The last-owner guard on
--    workspace_members also fired for the cascade from workspaces, so the
--    delete always failed. The guard now steps aside when the workspace
--    itself is gone; removing or demoting the last owner of a workspace that
--    still exists is blocked exactly as before.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.seed_default_pipeline(p_workspace_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_pipeline_id uuid;
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.pipelines
    WHERE workspace_id = p_workspace_id AND is_default = true
  ) THEN
    RETURN;
  END IF;

  INSERT INTO public.pipelines (workspace_id, name, is_default, position)
  VALUES (p_workspace_id, 'Default', true, 0)
  RETURNING id INTO v_pipeline_id;

  INSERT INTO public.pipeline_stages
    (pipeline_id, workspace_id, name, kind, color, probability, position)
  VALUES
    (v_pipeline_id, p_workspace_id, 'New',       'open', 'zinc',     10, 0),
    (v_pipeline_id, p_workspace_id, 'Qualified', 'open', 'blue',     30, 1),
    (v_pipeline_id, p_workspace_id, 'Proposal',  'open', 'amber',    60, 2),
    (v_pipeline_id, p_workspace_id, 'Won',       'won',  'emerald', 100, 3),
    (v_pipeline_id, p_workspace_id, 'Lost',      'lost', 'rose',      0, 4);
END;
$$;

REVOKE ALL ON FUNCTION public.seed_default_pipeline(uuid) FROM public;

CREATE OR REPLACE FUNCTION public.handle_new_workspace()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  PERFORM public.seed_default_pipeline(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_workspace_created ON public.workspaces;
CREATE TRIGGER on_workspace_created
  AFTER INSERT ON public.workspaces
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_workspace();

-- Backfill workspaces created after 0025.
DO $$
DECLARE
  w record;
BEGIN
  FOR w IN
    SELECT id FROM public.workspaces ws
    WHERE NOT EXISTS (
      SELECT 1 FROM public.pipelines p
      WHERE p.workspace_id = ws.id AND p.is_default = true
    )
  LOOP
    PERFORM public.seed_default_pipeline(w.id);
  END LOOP;
END;
$$;

-- Last-owner guard: same rules as 0060, but a cascade from a deleted
-- workspace is allowed through.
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

  IF TG_OP = 'DELETE'
     AND NOT EXISTS (SELECT 1 FROM public.workspaces WHERE id = OLD.workspace_id) THEN
    RETURN OLD;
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
