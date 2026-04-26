"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { savedViews } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import { createSavedViewSchema, idSchema } from "./schemas";

const PATH_FOR_ENTITY: Record<string, string> = {
  deal: "/deals",
  contact: "/contacts",
  company: "/companies",
  quote: "/quotes",
  task: "/tasks",
};

export const createSavedViewAction = workspaceActionClient
  .inputSchema(createSavedViewSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .insert(savedViews)
      .values({
        workspaceId: ctx.workspaceId,
        userId: ctx.userId,
        entity: parsedInput.entity,
        name: parsedInput.name.trim(),
        queryString: parsedInput.queryString,
      })
      .returning({ id: savedViews.id });

    if (!row) throw new ActionError("Failed to save view");

    const path = PATH_FOR_ENTITY[parsedInput.entity];
    if (path) revalidatePath(path);
    return { id: row.id };
  });

export const deleteSavedViewAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .delete(savedViews)
      .where(
        and(
          eq(savedViews.id, parsedInput.id),
          eq(savedViews.workspaceId, ctx.workspaceId),
          eq(savedViews.userId, ctx.userId),
        ),
      )
      .returning({ id: savedViews.id, entity: savedViews.entity });

    if (!row) throw new ActionError("View not found");

    const path = PATH_FOR_ENTITY[row.entity];
    if (path) revalidatePath(path);
    return { id: row.id };
  });
