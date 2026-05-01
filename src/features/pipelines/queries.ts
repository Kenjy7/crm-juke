import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { pipelineStages, pipelines } from "@/lib/db/schema";

export async function listPipelines() {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const ps = await tx
      .select()
      .from(pipelines)
      .orderBy(asc(pipelines.position), asc(pipelines.name));
    const stages = await tx
      .select()
      .from(pipelineStages)
      .orderBy(asc(pipelineStages.pipelineId), asc(pipelineStages.position));

    return ps.map((p) => ({
      ...p,
      stages: stages.filter((s) => s.pipelineId === p.id),
    }));
  });
}

export async function getDefaultPipeline() {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [p] = await tx
      .select()
      .from(pipelines)
      .where(eq(pipelines.isDefault, true))
      .limit(1);
    if (!p) return null;
    const stages = await tx
      .select()
      .from(pipelineStages)
      .where(eq(pipelineStages.pipelineId, p.id))
      .orderBy(asc(pipelineStages.position));
    return { ...p, stages };
  });
}

export async function getPipeline(id: string) {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [p] = await tx
      .select()
      .from(pipelines)
      .where(eq(pipelines.id, id))
      .limit(1);
    if (!p) return null;
    const stages = await tx
      .select()
      .from(pipelineStages)
      .where(eq(pipelineStages.pipelineId, p.id))
      .orderBy(asc(pipelineStages.position));
    return { ...p, stages };
  });
}

export async function listStagesFor(pipelineId: string) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(pipelineStages)
      .where(eq(pipelineStages.pipelineId, pipelineId))
      .orderBy(asc(pipelineStages.position)),
  );
}
