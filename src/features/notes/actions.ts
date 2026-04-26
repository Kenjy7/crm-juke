"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { notes } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  createNoteSchema,
  idSchema,
  updateNoteSchema,
} from "./schemas";

const pathFor = (relatedType: string, relatedId: string) => {
  switch (relatedType) {
    case "contact":
      return `/contacts/${relatedId}`;
    case "company":
      return `/companies/${relatedId}`;
    case "deal":
      return `/deals/${relatedId}`;
    default:
      return "/";
  }
};

export const createNoteAction = workspaceActionClient
  .inputSchema(createNoteSchema)
  .action(async ({ parsedInput, ctx }) => {
    const relations = {
      contactId: parsedInput.relatedType === "contact" ? parsedInput.relatedId : null,
      companyId: parsedInput.relatedType === "company" ? parsedInput.relatedId : null,
      dealId: parsedInput.relatedType === "deal" ? parsedInput.relatedId : null,
    };

    const [row] = await ctx.db
      .insert(notes)
      .values({
        workspaceId: ctx.workspaceId,
        createdById: ctx.userId,
        content: parsedInput.content.trim(),
        ...relations,
      })
      .returning({ id: notes.id });

    if (!row) throw new ActionError("Failed to create note");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "note_added",
      objectType: parsedInput.relatedType,
      objectId: parsedInput.relatedId,
      metadata: { noteId: row.id },
    });

    revalidatePath(pathFor(parsedInput.relatedType, parsedInput.relatedId));
    return { id: row.id };
  });

export const updateNoteAction = workspaceActionClient
  .inputSchema(updateNoteSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .update(notes)
      .set({ content: parsedInput.content.trim() })
      .where(
        and(
          eq(notes.id, parsedInput.id),
          eq(notes.workspaceId, ctx.workspaceId),
        ),
      )
      .returning({
        id: notes.id,
        contactId: notes.contactId,
        companyId: notes.companyId,
        dealId: notes.dealId,
      });

    if (!row) throw new ActionError("Note not found");

    if (row.contactId)
      revalidatePath(`/contacts/${row.contactId}`);
    if (row.companyId)
      revalidatePath(`/companies/${row.companyId}`);
    if (row.dealId) revalidatePath(`/deals/${row.dealId}`);

    return { id: row.id };
  });

export const deleteNoteAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .delete(notes)
      .where(
        and(
          eq(notes.id, parsedInput.id),
          eq(notes.workspaceId, ctx.workspaceId),
        ),
      )
      .returning({
        id: notes.id,
        contactId: notes.contactId,
        companyId: notes.companyId,
        dealId: notes.dealId,
      });

    if (!row) throw new ActionError("Note not found");

    if (row.contactId)
      revalidatePath(`/contacts/${row.contactId}`);
    if (row.companyId)
      revalidatePath(`/companies/${row.companyId}`);
    if (row.dealId) revalidatePath(`/deals/${row.dealId}`);

    return { id: row.id };
  });
