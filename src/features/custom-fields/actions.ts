"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { customFieldDefinitions } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  createDefinitionSchema,
  idSchema,
  parseSelectOptions,
  updateDefinitionSchema,
} from "./schemas";

export const createDefinitionAction = workspaceActionClient
  .inputSchema(createDefinitionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const options =
      parsedInput.type === "select"
        ? parseSelectOptions(parsedInput.options)
        : [];
    if (parsedInput.type === "select" && options.length === 0) {
      throw new ActionError("Select fields need at least one option");
    }

    const [row] = await ctx.db
      .insert(customFieldDefinitions)
      .values({
        workspaceId: ctx.workspaceId,
        entity: parsedInput.entity,
        key: parsedInput.key,
        label: parsedInput.label,
        type: parsedInput.type,
        required: parsedInput.required,
        position: parsedInput.position,
        options,
      })
      .returning({ id: customFieldDefinitions.id });

    if (!row) throw new ActionError("Failed to create field");

    revalidatePath("/settings/custom-fields");
    return { id: row.id };
  });

export const updateDefinitionAction = workspaceActionClient
  .inputSchema(updateDefinitionSchema)
  .action(async ({ parsedInput, ctx }) => {
    const options =
      parsedInput.type === "select"
        ? parseSelectOptions(parsedInput.options)
        : [];
    if (parsedInput.type === "select" && options.length === 0) {
      throw new ActionError("Select fields need at least one option");
    }

    await ctx.db
      .update(customFieldDefinitions)
      .set({
        entity: parsedInput.entity,
        key: parsedInput.key,
        label: parsedInput.label,
        type: parsedInput.type,
        required: parsedInput.required,
        position: parsedInput.position,
        options,
      })
      .where(
        and(
          eq(customFieldDefinitions.id, parsedInput.id),
          eq(customFieldDefinitions.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/settings/custom-fields");
    return { id: parsedInput.id };
  });

export const deleteDefinitionAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .delete(customFieldDefinitions)
      .where(
        and(
          eq(customFieldDefinitions.id, parsedInput.id),
          eq(customFieldDefinitions.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/settings/custom-fields");
    return { id: parsedInput.id };
  });
