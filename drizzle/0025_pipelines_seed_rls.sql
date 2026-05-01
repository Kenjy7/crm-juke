-- ============================================================================
-- 0025_pipelines_seed_rls.sql
-- Seeds a default pipeline + 5 standard stages per workspace, populates
-- deals.pipelineId/stageId from the legacy enum, and enables RLS.
-- ============================================================================

ALTER TABLE "pipelines"       ENABLE ROW LEVEL SECURITY;
ALTER TABLE "pipeline_stages" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "members all pipelines" ON "pipelines"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

CREATE POLICY "members all pipeline_stages" ON "pipeline_stages"
  FOR ALL TO authenticated
  USING (public.is_workspace_member(workspace_id))
  WITH CHECK (public.is_workspace_member(workspace_id));

-- Seed: one default pipeline per workspace.
INSERT INTO "pipelines" (id, workspace_id, name, is_default, position)
SELECT gen_random_uuid(), w.id, 'Default', true, 0
FROM "workspaces" w
WHERE NOT EXISTS (
  SELECT 1 FROM "pipelines" p
  WHERE p.workspace_id = w.id AND p.is_default = true
);

-- Seed: standard 5 stages per default pipeline.
WITH stage_defs(name, kind, color, probability, position) AS (
  VALUES
    ('New',       'open'::pipeline_stage_kind, 'zinc',    10, 0),
    ('Qualified', 'open'::pipeline_stage_kind, 'blue',    30, 1),
    ('Proposal',  'open'::pipeline_stage_kind, 'amber',   60, 2),
    ('Won',       'won'::pipeline_stage_kind,  'emerald', 100, 3),
    ('Lost',      'lost'::pipeline_stage_kind, 'rose',     0, 4)
)
INSERT INTO "pipeline_stages" (id, pipeline_id, workspace_id, name, kind, color, probability, position)
SELECT gen_random_uuid(), p.id, p.workspace_id, sd.name, sd.kind, sd.color, sd.probability, sd.position
FROM "pipelines" p
CROSS JOIN stage_defs sd
WHERE p.is_default = true
  AND NOT EXISTS (
    SELECT 1 FROM "pipeline_stages" ps
    WHERE ps.pipeline_id = p.id AND ps.position = sd.position
  );

-- Map existing deals onto the default pipeline + matching stage.
UPDATE "deals" d
SET
  pipeline_id = p.id,
  stage_id = (
    SELECT ps.id
    FROM "pipeline_stages" ps
    WHERE ps.pipeline_id = p.id
      AND lower(ps.name) = CASE d.stage
        WHEN 'new'       THEN 'new'
        WHEN 'qualified' THEN 'qualified'
        WHEN 'proposal'  THEN 'proposal'
        WHEN 'won'       THEN 'won'
        WHEN 'lost'      THEN 'lost'
      END
    LIMIT 1
  )
FROM "pipelines" p
WHERE p.workspace_id = d.workspace_id
  AND p.is_default = true
  AND d.pipeline_id IS NULL;
