"use server";

import { and, asc, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { pipelineStages, pipelines } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  createPipelineSchema,
  createStageSchema,
  idSchema,
  reorderStagesSchema,
  updatePipelineSchema,
  updateStageSchema,
} from "./schemas";

export const createPipelineAction = workspaceActionClient
  .inputSchema(createPipelineSchema)
  .action(async ({ parsedInput, ctx }) => {
    if (parsedInput.isDefault) {
      await ctx.db
        .update(pipelines)
        .set({ isDefault: false })
        .where(eq(pipelines.workspaceId, ctx.workspaceId));
    }

    const [row] = await ctx.db
      .insert(pipelines)
      .values({
        workspaceId: ctx.workspaceId,
        name: parsedInput.name,
        isDefault: parsedInput.isDefault,
      })
      .returning({ id: pipelines.id });

    if (!row) throw new ActionError("Failed to create pipeline");

    revalidatePath("/settings/pipelines");
    revalidatePath("/deals/kanban");
    return { id: row.id };
  });

export const updatePipelineAction = workspaceActionClient
  .inputSchema(updatePipelineSchema)
  .action(async ({ parsedInput, ctx }) => {
    if (parsedInput.isDefault) {
      await ctx.db
        .update(pipelines)
        .set({ isDefault: false })
        .where(
          and(
            eq(pipelines.workspaceId, ctx.workspaceId),
            ne(pipelines.id, parsedInput.id),
          ),
        );
    }

    await ctx.db
      .update(pipelines)
      .set({ name: parsedInput.name, isDefault: parsedInput.isDefault })
      .where(
        and(
          eq(pipelines.id, parsedInput.id),
          eq(pipelines.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/settings/pipelines");
    return { id: parsedInput.id };
  });

export const deletePipelineAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [target] = await ctx.db
      .select({ id: pipelines.id, isDefault: pipelines.isDefault })
      .from(pipelines)
      .where(
        and(
          eq(pipelines.id, parsedInput.id),
          eq(pipelines.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);

    if (!target) throw new ActionError("Pipeline not found");
    if (target.isDefault) {
      throw new ActionError(
        "Cannot delete the default pipeline. Set another as default first.",
      );
    }

    await ctx.db
      .delete(pipelines)
      .where(
        and(
          eq(pipelines.id, parsedInput.id),
          eq(pipelines.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/settings/pipelines");
    return { id: parsedInput.id };
  });

export const createStageAction = workspaceActionClient
  .inputSchema(createStageSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [pipe] = await ctx.db
      .select({ id: pipelines.id })
      .from(pipelines)
      .where(
        and(
          eq(pipelines.id, parsedInput.pipelineId),
          eq(pipelines.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);

    if (!pipe) throw new ActionError("Pipeline not found");

    const [row] = await ctx.db
      .insert(pipelineStages)
      .values({
        pipelineId: parsedInput.pipelineId,
        workspaceId: ctx.workspaceId,
        name: parsedInput.name,
        kind: parsedInput.kind,
        color: parsedInput.color,
        probability: parsedInput.probability,
        position: parsedInput.position,
      })
      .returning({ id: pipelineStages.id });

    if (!row) throw new ActionError("Failed to create stage");

    revalidatePath("/settings/pipelines");
    revalidatePath("/deals/kanban");
    return { id: row.id };
  });

export const updateStageAction = workspaceActionClient
  .inputSchema(updateStageSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .update(pipelineStages)
      .set({
        name: parsedInput.name,
        kind: parsedInput.kind,
        color: parsedInput.color,
        probability: parsedInput.probability,
        position: parsedInput.position,
      })
      .where(
        and(
          eq(pipelineStages.id, parsedInput.id),
          eq(pipelineStages.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/settings/pipelines");
    revalidatePath("/deals/kanban");
    return { id: parsedInput.id };
  });

export const deleteStageAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .delete(pipelineStages)
      .where(
        and(
          eq(pipelineStages.id, parsedInput.id),
          eq(pipelineStages.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/settings/pipelines");
    revalidatePath("/deals/kanban");
    return { id: parsedInput.id };
  });

export const reorderStagesAction = workspaceActionClient
  .inputSchema(reorderStagesSchema)
  .action(async ({ parsedInput, ctx }) => {
    for (let i = 0; i < parsedInput.ids.length; i++) {
      await ctx.db
        .update(pipelineStages)
        .set({ position: i })
        .where(
          and(
            eq(pipelineStages.id, parsedInput.ids[i]!),
            eq(pipelineStages.pipelineId, parsedInput.pipelineId),
            eq(pipelineStages.workspaceId, ctx.workspaceId),
          ),
        );
    }
    revalidatePath("/settings/pipelines");
    revalidatePath("/deals/kanban");
    return { ok: true };
  });
