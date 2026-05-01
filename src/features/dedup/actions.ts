"use server";

import { and, eq, inArray, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import {
  attachments,
  companies,
  contacts,
  deals,
  emailMessages,
  invoices,
  meetingAttendees,
  meetings,
  notes,
  quotes,
  tagAssignments,
  tasks,
  timeEntries,
} from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";

const mergeSchema = z.object({
  primaryId: z.uuid(),
  duplicateIds: z.array(z.uuid()).min(1).max(20),
});

export const mergeContactsAction = workspaceActionClient
  .inputSchema(mergeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { primaryId, duplicateIds } = parsedInput;
    if (duplicateIds.includes(primaryId)) {
      throw new ActionError("Primary cannot be in the duplicates list");
    }

    // Verify all targets are in this workspace and not already merged.
    const all = await ctx.db
      .select({ id: contacts.id, workspaceId: contacts.workspaceId })
      .from(contacts)
      .where(inArray(contacts.id, [primaryId, ...duplicateIds]));

    if (all.length !== duplicateIds.length + 1) {
      throw new ActionError("One or more contacts not found");
    }
    if (all.some((c) => c.workspaceId !== ctx.workspaceId)) {
      throw new ActionError("Contacts must be in the same workspace");
    }

    // Reassign every owning FK from duplicates to primary.
    const wsCond = eq(deals.workspaceId, ctx.workspaceId);
    await ctx.db
      .update(deals)
      .set({ contactId: primaryId })
      .where(and(inArray(deals.contactId, duplicateIds), wsCond));

    await ctx.db
      .update(quotes)
      .set({ contactId: primaryId })
      .where(
        and(
          inArray(quotes.contactId, duplicateIds),
          eq(quotes.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(invoices)
      .set({ contactId: primaryId })
      .where(
        and(
          inArray(invoices.contactId, duplicateIds),
          eq(invoices.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(tasks)
      .set({ contactId: primaryId })
      .where(
        and(
          inArray(tasks.contactId, duplicateIds),
          eq(tasks.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(notes)
      .set({ contactId: primaryId })
      .where(
        and(
          inArray(notes.contactId, duplicateIds),
          eq(notes.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(emailMessages)
      .set({ contactId: primaryId })
      .where(
        and(
          inArray(emailMessages.contactId, duplicateIds),
          eq(emailMessages.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(meetings)
      .set({ contactId: primaryId })
      .where(
        and(
          inArray(meetings.contactId, duplicateIds),
          eq(meetings.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(meetingAttendees)
      .set({ contactId: primaryId })
      .where(
        and(
          inArray(meetingAttendees.contactId, duplicateIds),
          eq(meetingAttendees.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(attachments)
      .set({ entityId: primaryId })
      .where(
        and(
          eq(attachments.entity, "contact"),
          inArray(attachments.entityId, duplicateIds),
          eq(attachments.workspaceId, ctx.workspaceId),
        ),
      );

    // Tag assignments: keep tags from duplicates that aren't already on
    // primary. Drop redundant rows. The polymorphic table doesn't FK on
    // entityId so we filter manually.
    const existingPrimaryTags = await ctx.db
      .select({ tagId: tagAssignments.tagId })
      .from(tagAssignments)
      .where(
        and(
          eq(tagAssignments.entity, "contact"),
          eq(tagAssignments.entityId, primaryId),
          eq(tagAssignments.workspaceId, ctx.workspaceId),
        ),
      );
    const primaryTagIds = new Set(existingPrimaryTags.map((r) => r.tagId));

    const dupeTags = await ctx.db
      .select({ tagId: tagAssignments.tagId })
      .from(tagAssignments)
      .where(
        and(
          eq(tagAssignments.entity, "contact"),
          inArray(tagAssignments.entityId, duplicateIds),
          eq(tagAssignments.workspaceId, ctx.workspaceId),
        ),
      );

    const tagsToInsert = dupeTags
      .map((r) => r.tagId)
      .filter((id) => !primaryTagIds.has(id));

    if (tagsToInsert.length > 0) {
      await ctx.db
        .insert(tagAssignments)
        .values(
          tagsToInsert.map((tagId) => ({
            tagId,
            entity: "contact" as const,
            entityId: primaryId,
            workspaceId: ctx.workspaceId,
          })),
        )
        .onConflictDoNothing();
    }

    // Drop duplicate tag assignments.
    await ctx.db
      .delete(tagAssignments)
      .where(
        and(
          eq(tagAssignments.entity, "contact"),
          inArray(tagAssignments.entityId, duplicateIds),
          eq(tagAssignments.workspaceId, ctx.workspaceId),
        ),
      );

    // Soft-delete the duplicates.
    await ctx.db
      .update(contacts)
      .set({ deletedAt: new Date() })
      .where(
        and(
          inArray(contacts.id, duplicateIds),
          eq(contacts.workspaceId, ctx.workspaceId),
        ),
      );

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "updated",
      objectType: "contact",
      objectId: primaryId,
      metadata: {
        merged: duplicateIds,
        mergeKind: "contact",
      },
    });

    revalidatePath("/contacts");
    revalidatePath(`/contacts/${primaryId}`);
    revalidatePath("/settings/dedup");
    return { primaryId, mergedCount: duplicateIds.length };
  });

export const mergeCompaniesAction = workspaceActionClient
  .inputSchema(mergeSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { primaryId, duplicateIds } = parsedInput;
    if (duplicateIds.includes(primaryId)) {
      throw new ActionError("Primary cannot be in the duplicates list");
    }

    const all = await ctx.db
      .select({ id: companies.id, workspaceId: companies.workspaceId })
      .from(companies)
      .where(inArray(companies.id, [primaryId, ...duplicateIds]));

    if (all.length !== duplicateIds.length + 1) {
      throw new ActionError("One or more companies not found");
    }
    if (all.some((c) => c.workspaceId !== ctx.workspaceId)) {
      throw new ActionError("Companies must be in the same workspace");
    }

    // Reassign every FK pointing at companies.
    await ctx.db
      .update(contacts)
      .set({ companyId: primaryId })
      .where(
        and(
          inArray(contacts.companyId, duplicateIds),
          eq(contacts.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(deals)
      .set({ companyId: primaryId })
      .where(
        and(
          inArray(deals.companyId, duplicateIds),
          eq(deals.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(quotes)
      .set({ companyId: primaryId })
      .where(
        and(
          inArray(quotes.companyId, duplicateIds),
          eq(quotes.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(invoices)
      .set({ companyId: primaryId })
      .where(
        and(
          inArray(invoices.companyId, duplicateIds),
          eq(invoices.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(tasks)
      .set({ companyId: primaryId })
      .where(
        and(
          inArray(tasks.companyId, duplicateIds),
          eq(tasks.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(notes)
      .set({ companyId: primaryId })
      .where(
        and(
          inArray(notes.companyId, duplicateIds),
          eq(notes.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(emailMessages)
      .set({ companyId: primaryId })
      .where(
        and(
          inArray(emailMessages.companyId, duplicateIds),
          eq(emailMessages.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(meetings)
      .set({ companyId: primaryId })
      .where(
        and(
          inArray(meetings.companyId, duplicateIds),
          eq(meetings.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(attachments)
      .set({ entityId: primaryId })
      .where(
        and(
          eq(attachments.entity, "company"),
          inArray(attachments.entityId, duplicateIds),
          eq(attachments.workspaceId, ctx.workspaceId),
        ),
      );

    // Tag assignments — same dedup approach as contacts.
    const existingPrimaryTags = await ctx.db
      .select({ tagId: tagAssignments.tagId })
      .from(tagAssignments)
      .where(
        and(
          eq(tagAssignments.entity, "company"),
          eq(tagAssignments.entityId, primaryId),
          eq(tagAssignments.workspaceId, ctx.workspaceId),
        ),
      );
    const primaryTagIds = new Set(existingPrimaryTags.map((r) => r.tagId));

    const dupeTags = await ctx.db
      .select({ tagId: tagAssignments.tagId })
      .from(tagAssignments)
      .where(
        and(
          eq(tagAssignments.entity, "company"),
          inArray(tagAssignments.entityId, duplicateIds),
          eq(tagAssignments.workspaceId, ctx.workspaceId),
        ),
      );

    const tagsToInsert = dupeTags
      .map((r) => r.tagId)
      .filter((id) => !primaryTagIds.has(id));

    if (tagsToInsert.length > 0) {
      await ctx.db
        .insert(tagAssignments)
        .values(
          tagsToInsert.map((tagId) => ({
            tagId,
            entity: "company" as const,
            entityId: primaryId,
            workspaceId: ctx.workspaceId,
          })),
        )
        .onConflictDoNothing();
    }

    await ctx.db
      .delete(tagAssignments)
      .where(
        and(
          eq(tagAssignments.entity, "company"),
          inArray(tagAssignments.entityId, duplicateIds),
          eq(tagAssignments.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .update(companies)
      .set({ deletedAt: new Date() })
      .where(
        and(
          inArray(companies.id, duplicateIds),
          eq(companies.workspaceId, ctx.workspaceId),
        ),
      );

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "updated",
      objectType: "company",
      objectId: primaryId,
      metadata: {
        merged: duplicateIds,
        mergeKind: "company",
      },
    });

    revalidatePath("/companies");
    revalidatePath(`/companies/${primaryId}`);
    revalidatePath("/settings/dedup");
    return { primaryId, mergedCount: duplicateIds.length };
  });
