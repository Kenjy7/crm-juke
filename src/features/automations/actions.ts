"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { automations } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  type AutomationFormValues,
  automationFormSchema,
  idSchema,
  updateAutomationSchema,
} from "./schemas";

function buildTriggerConfig(input: AutomationFormValues): Record<string, unknown> {
  if (input.trigger === "deal_stage_changed") {
    return { stageKind: input.triggerStageKind };
  }
  return {};
}

export const createAutomationAction = workspaceActionClient
  .inputSchema(automationFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .insert(automations)
      .values({
        workspaceId: ctx.workspaceId,
        name: parsedInput.name,
        description:
          parsedInput.description.trim() === ""
            ? null
            : parsedInput.description.trim(),
        trigger: parsedInput.trigger,
        triggerConfig: buildTriggerConfig(parsedInput),
        actions: parsedInput.actions,
        enabled: parsedInput.enabled,
      })
      .returning({ id: automations.id });

    if (!row) throw new ActionError("Failed to create automation");

    revalidatePath("/settings/automations");
    return { id: row.id };
  });

export const updateAutomationAction = workspaceActionClient
  .inputSchema(updateAutomationSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .update(automations)
      .set({
        name: parsedInput.name,
        description:
          parsedInput.description.trim() === ""
            ? null
            : parsedInput.description.trim(),
        trigger: parsedInput.trigger,
        triggerConfig: buildTriggerConfig(parsedInput),
        actions: parsedInput.actions,
        enabled: parsedInput.enabled,
      })
      .where(
        and(
          eq(automations.id, parsedInput.id),
          eq(automations.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/settings/automations");
    return { id: parsedInput.id };
  });

export const toggleAutomationAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [current] = await ctx.db
      .select({ enabled: automations.enabled })
      .from(automations)
      .where(
        and(
          eq(automations.id, parsedInput.id),
          eq(automations.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);
    if (!current) throw new ActionError("Automation not found");

    await ctx.db
      .update(automations)
      .set({ enabled: !current.enabled })
      .where(
        and(
          eq(automations.id, parsedInput.id),
          eq(automations.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/settings/automations");
    return { id: parsedInput.id };
  });

export const deleteAutomationAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .delete(automations)
      .where(
        and(
          eq(automations.id, parsedInput.id),
          eq(automations.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/settings/automations");
    return { id: parsedInput.id };
  });
