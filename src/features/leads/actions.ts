"use server";

import { and, asc, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { contacts, deals, pipelineStages, pipelines } from "@/lib/db/schema";
import { orNull } from "@/lib/form-helpers";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  bulkSetLeadStatusSchema,
  convertLeadSchema,
  newLeadSchema,
  updateLeadStatusSchema,
} from "./schemas";

const leadName = (c: { firstName: string; lastName: string | null }) =>
  [c.firstName, c.lastName].filter(Boolean).join(" ");

export const createLeadAction = workspaceActionClient
  .inputSchema(newLeadSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .insert(contacts)
      .values({
        workspaceId: ctx.workspaceId,
        firstName: parsedInput.firstName.trim(),
        lastName: orNull(parsedInput.lastName),
        email: orNull(parsedInput.email)?.toLowerCase() ?? null,
        phone: orNull(parsedInput.phone),
        companyId: orNull(parsedInput.companyId),
        leadStatus: parsedInput.status,
        leadSource: orNull(parsedInput.source),
        leadStatusChangedAt: new Date(),
      })
      .returning({ id: contacts.id });

    if (!row) throw new ActionError("Failed to create lead");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "created",
      objectType: "contact",
      objectId: row.id,
      metadata: {
        name: leadName(parsedInput),
        lead: true,
        status: parsedInput.status,
      },
    });

    revalidatePath("/leads");
    revalidatePath("/contacts");
    return { id: row.id };
  });

export const updateLeadStatusAction = workspaceActionClient
  .inputSchema(updateLeadStatusSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [existing] = await ctx.db
      .select({
        id: contacts.id,
        firstName: contacts.firstName,
        lastName: contacts.lastName,
        leadStatus: contacts.leadStatus,
      })
      .from(contacts)
      .where(
        and(
          eq(contacts.id, parsedInput.id),
          eq(contacts.workspaceId, ctx.workspaceId),
          isNull(contacts.deletedAt),
        ),
      )
      .limit(1);

    if (!existing) throw new ActionError("Lead not found");
    if (existing.leadStatus === parsedInput.status) {
      return { id: existing.id };
    }

    await ctx.db
      .update(contacts)
      .set({
        leadStatus: parsedInput.status,
        leadStatusChangedAt: new Date(),
      })
      .where(eq(contacts.id, existing.id));

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "stage_changed",
      objectType: "contact",
      objectId: existing.id,
      metadata: {
        name: leadName(existing),
        from: existing.leadStatus,
        to: parsedInput.status,
        lead: true,
      },
    });

    revalidatePath("/leads");
    revalidatePath(`/contacts/${existing.id}`);
    return { id: existing.id };
  });

/**
 * Puts a selection of contacts on the leads board (or moves them to
 * another status). Contacts already on that status are left untouched so
 * their leadStatusChangedAt keeps meaning "last real move".
 */
export const bulkSetLeadStatusAction = workspaceActionClient
  .inputSchema(bulkSetLeadStatusSchema)
  .action(async ({ parsedInput, ctx }) => {
    const updated = await ctx.db
      .update(contacts)
      .set({
        leadStatus: parsedInput.status,
        leadStatusChangedAt: new Date(),
      })
      .where(
        and(
          inArray(contacts.id, parsedInput.ids),
          eq(contacts.workspaceId, ctx.workspaceId),
          isNull(contacts.deletedAt),
          or(
            isNull(contacts.leadStatus),
            ne(contacts.leadStatus, parsedInput.status),
          ),
        ),
      )
      .returning({
        id: contacts.id,
        firstName: contacts.firstName,
        lastName: contacts.lastName,
      });

    for (const row of updated) {
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "stage_changed",
        objectType: "contact",
        objectId: row.id,
        metadata: {
          name: leadName(row),
          to: parsedInput.status,
          lead: true,
          bulk: true,
        },
      });
    }

    revalidatePath("/leads");
    revalidatePath("/contacts");
    return { count: updated.length };
  });

/**
 * Turns a qualified lead into a deal: creates the deal on the default
 * pipeline's first open stage, links it to the lead (and their company),
 * and marks the lead as `customer` so it leaves the follow-up board.
 */
export const convertLeadToDealAction = workspaceActionClient
  .inputSchema(convertLeadSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [lead] = await ctx.db
      .select({
        id: contacts.id,
        firstName: contacts.firstName,
        lastName: contacts.lastName,
        companyId: contacts.companyId,
      })
      .from(contacts)
      .where(
        and(
          eq(contacts.id, parsedInput.id),
          eq(contacts.workspaceId, ctx.workspaceId),
          isNull(contacts.deletedAt),
        ),
      )
      .limit(1);

    if (!lead) throw new ActionError("Lead not found");

    // Put the deal on the default pipeline's first open stage when one
    // exists — same placement a deal created from the board would get.
    const [defaultPipeline] = await ctx.db
      .select({ id: pipelines.id })
      .from(pipelines)
      .where(
        and(
          eq(pipelines.workspaceId, ctx.workspaceId),
          eq(pipelines.isDefault, true),
        ),
      )
      .limit(1);

    let stageId: string | null = null;
    if (defaultPipeline) {
      const [stage] = await ctx.db
        .select({ id: pipelineStages.id })
        .from(pipelineStages)
        .where(
          and(
            eq(pipelineStages.pipelineId, defaultPipeline.id),
            eq(pipelineStages.kind, "open"),
          ),
        )
        .orderBy(asc(pipelineStages.position))
        .limit(1);
      stageId = stage?.id ?? null;
    }

    const title =
      parsedInput.title.trim() === ""
        ? `${leadName(lead)} — new deal`
        : parsedInput.title.trim();

    const [deal] = await ctx.db
      .insert(deals)
      .values({
        workspaceId: ctx.workspaceId,
        title,
        stage: "new",
        pipelineId: defaultPipeline?.id ?? null,
        stageId,
        contactId: lead.id,
        companyId: lead.companyId,
      })
      .returning({ id: deals.id });

    if (!deal) throw new ActionError("Failed to create deal");

    await ctx.db
      .update(contacts)
      .set({ leadStatus: "customer", leadStatusChangedAt: new Date() })
      .where(eq(contacts.id, lead.id));

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "created",
      objectType: "deal",
      objectId: deal.id,
      metadata: { title, convertedFromLead: leadName(lead) },
    });

    revalidatePath("/leads");
    revalidatePath("/deals");
    revalidatePath(`/contacts/${lead.id}`);
    return { dealId: deal.id };
  });
