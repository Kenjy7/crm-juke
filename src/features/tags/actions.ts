"use server";

import { and, eq, inArray, notInArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { tagAssignments, tags } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  idSchema,
  setTagsSchema,
  tagFormSchema,
  updateTagSchema,
} from "./schemas";

const REVALIDATE_PATHS_FOR_ENTITY: Record<string, string[]> = {
  company: ["/companies"],
  contact: ["/contacts"],
  deal: ["/deals"],
  quote: ["/quotes"],
  invoice: ["/invoices"],
};

function revalidateForEntity(entity: string, entityId: string) {
  const paths = REVALIDATE_PATHS_FOR_ENTITY[entity] ?? [];
  for (const p of paths) {
    revalidatePath(p);
    revalidatePath(`${p}/${entityId}`);
  }
}

export const createTagAction = workspaceActionClient
  .inputSchema(tagFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .insert(tags)
      .values({
        workspaceId: ctx.workspaceId,
        name: parsedInput.name.trim(),
        color: parsedInput.color,
      })
      .returning({ id: tags.id });

    if (!row) throw new ActionError("Failed to create tag");

    revalidatePath("/settings/tags");
    return { id: row.id };
  });

export const updateTagAction = workspaceActionClient
  .inputSchema(updateTagSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { id, ...rest } = parsedInput;

    const [row] = await ctx.db
      .update(tags)
      .set({ name: rest.name.trim(), color: rest.color })
      .where(and(eq(tags.id, id), eq(tags.workspaceId, ctx.workspaceId)))
      .returning({ id: tags.id });

    if (!row) throw new ActionError("Tag not found");

    revalidatePath("/settings/tags");
    revalidatePath("/companies");
    revalidatePath("/contacts");
    revalidatePath("/deals");
    revalidatePath("/quotes");
    revalidatePath("/invoices");
    return { id: row.id };
  });

export const deleteTagAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .delete(tags)
      .where(
        and(eq(tags.id, parsedInput.id), eq(tags.workspaceId, ctx.workspaceId)),
      )
      .returning({ id: tags.id });

    if (!row) throw new ActionError("Tag not found");

    revalidatePath("/settings/tags");
    return { id: row.id };
  });

// Replace the entire tag-set on an entity in one action.
export const setEntityTagsAction = workspaceActionClient
  .inputSchema(setTagsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { entity, entityId, tagIds } = parsedInput;

    // Validate that all given tag ids belong to this workspace.
    if (tagIds.length > 0) {
      const valid = await ctx.db
        .select({ id: tags.id })
        .from(tags)
        .where(
          and(
            eq(tags.workspaceId, ctx.workspaceId),
            inArray(tags.id, tagIds),
          ),
        );
      if (valid.length !== tagIds.length) {
        throw new ActionError("One or more tags don't belong to this workspace.");
      }
    }

    // Delete removed assignments, insert new ones — diff against current.
    const existing = await ctx.db
      .select({ tagId: tagAssignments.tagId })
      .from(tagAssignments)
      .where(
        and(
          eq(tagAssignments.entity, entity),
          eq(tagAssignments.entityId, entityId),
          eq(tagAssignments.workspaceId, ctx.workspaceId),
        ),
      );
    const existingIds = new Set(existing.map((r) => r.tagId));
    const targetIds = new Set(tagIds);

    const toRemove = [...existingIds].filter((id) => !targetIds.has(id));
    const toAdd = [...targetIds].filter((id) => !existingIds.has(id));

    if (toRemove.length > 0) {
      await ctx.db
        .delete(tagAssignments)
        .where(
          and(
            eq(tagAssignments.entity, entity),
            eq(tagAssignments.entityId, entityId),
            eq(tagAssignments.workspaceId, ctx.workspaceId),
            inArray(tagAssignments.tagId, toRemove),
          ),
        );
    }

    if (toAdd.length > 0) {
      await ctx.db.insert(tagAssignments).values(
        toAdd.map((tagId) => ({
          tagId,
          entity,
          entityId,
          workspaceId: ctx.workspaceId,
        })),
      );
    }

    revalidateForEntity(entity, entityId);
    return { added: toAdd.length, removed: toRemove.length };
  });
