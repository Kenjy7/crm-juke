"use server";

import { and, eq, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { companies, contacts, prospects, prospectSearches } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import { runProspectSearch } from "./run";
import {
  dismissSchema,
  idSchema,
  idsSchema,
  PROSPECT_ROW_SOURCE_LABELS,
  saveSearchSchema,
} from "./schemas";

export const saveProspectSearchAction = workspaceActionClient
  .inputSchema(saveSearchSchema)
  .action(async ({ parsedInput, ctx }) => {
    const values = {
      name: parsedInput.name,
      source: parsedInput.source,
      config: parsedInput.config,
      autoRun: parsedInput.autoRun,
    };

    if (parsedInput.id) {
      const [row] = await ctx.db
        .update(prospectSearches)
        // New criteria start a new round: drop a half-finished KBO scan.
        .set({ ...values, cursor: null })
        .where(
          and(
            eq(prospectSearches.id, parsedInput.id),
            eq(prospectSearches.workspaceId, ctx.workspaceId),
          ),
        )
        .returning({ id: prospectSearches.id });
      if (!row) throw new ActionError("Search not found");
      revalidatePath("/leads/prospects");
      return { id: row.id };
    }

    const [row] = await ctx.db
      .insert(prospectSearches)
      .values({ ...values, workspaceId: ctx.workspaceId })
      .returning({ id: prospectSearches.id });
    if (!row) throw new ActionError("Failed to save search");
    revalidatePath("/leads/prospects");
    return { id: row.id };
  });

export const deleteProspectSearchAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    // Found prospects stay (searchId is set null) so a review in
    // progress isn't lost.
    await ctx.db
      .delete(prospectSearches)
      .where(
        and(
          eq(prospectSearches.id, parsedInput.id),
          eq(prospectSearches.workspaceId, ctx.workspaceId),
        ),
      );
    revalidatePath("/leads/prospects");
    return { id: parsedInput.id };
  });

export const runProspectSearchAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [search] = await ctx.db
      .select()
      .from(prospectSearches)
      .where(
        and(
          eq(prospectSearches.id, parsedInput.id),
          eq(prospectSearches.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);
    if (!search) throw new ActionError("Search not found");

    const result = await runProspectSearch(search);
    revalidatePath("/leads/prospects");
    if (result.error) throw new ActionError(result.error);
    return result;
  });

/**
 * Accepts prospects: each becomes a company plus a lead on that company.
 * The business name stands in as the lead's name until you know who to
 * talk to.
 */
export const addProspectsAsLeadsAction = workspaceActionClient
  .inputSchema(idsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const rows = await ctx.db
      .select()
      .from(prospects)
      .where(
        and(
          inArray(prospects.id, parsedInput.ids),
          eq(prospects.workspaceId, ctx.workspaceId),
          eq(prospects.status, "new"),
        ),
      );

    let added = 0;
    for (const p of rows) {
      const address = {
        addressLine1: p.addressLine1,
        postalCode: p.postalCode,
        city: p.city,
        country: p.country,
      };
      const [company] = await ctx.db
        .insert(companies)
        .values({
          workspaceId: ctx.workspaceId,
          name: p.name,
          website: p.website,
          industry: p.category,
          vatNumber: p.vatNumber,
          notes: p.notes,
          email: p.email,
          phone: p.phone,
          foundedYear: p.foundedOn ? Number(p.foundedOn.slice(0, 4)) : null,
          ...address,
        })
        .returning({ id: companies.id });
      if (!company) continue;

      const [lead] = await ctx.db
        .insert(contacts)
        .values({
          workspaceId: ctx.workspaceId,
          firstName: p.name,
          email: p.email,
          phone: p.phone,
          companyId: company.id,
          leadStatus: "new",
          leadSource: PROSPECT_ROW_SOURCE_LABELS[p.source],
          leadStatusChangedAt: new Date(),
          ...address,
        })
        .returning({ id: contacts.id });
      if (!lead) continue;

      await ctx.db
        .update(prospects)
        .set({
          status: "added",
          companyId: company.id,
          contactId: lead.id,
          reviewedAt: new Date(),
        })
        .where(eq(prospects.id, p.id));

      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "created",
        objectType: "contact",
        objectId: lead.id,
        metadata: { name: p.name, lead: true, source: p.source },
      });
      added++;
    }

    revalidatePath("/leads/prospects");
    revalidatePath("/leads");
    revalidatePath("/companies");
    return { added };
  });

export const dismissProspectsAction = workspaceActionClient
  .inputSchema(dismissSchema)
  .action(async ({ parsedInput, ctx }) => {
    const rows = await ctx.db
      .update(prospects)
      .set({
        status: "dismissed",
        dismissReason: parsedInput.reason,
        dismissNote: parsedInput.note || null,
        reviewedAt: new Date(),
      })
      .where(
        and(
          inArray(prospects.id, parsedInput.ids),
          eq(prospects.workspaceId, ctx.workspaceId),
          eq(prospects.status, "new"),
        ),
      )
      .returning({ id: prospects.id });
    revalidatePath("/leads/prospects");
    return { dismissed: rows.length };
  });

/** Undo a dismissal: back to the review list, and out of the history the finder learns from. */
export const restoreProspectsAction = workspaceActionClient
  .inputSchema(idsSchema)
  .action(async ({ parsedInput, ctx }) => {
    const rows = await ctx.db
      .update(prospects)
      .set({ status: "new", dismissReason: null, dismissNote: null, reviewedAt: null })
      .where(
        and(
          inArray(prospects.id, parsedInput.ids),
          eq(prospects.workspaceId, ctx.workspaceId),
          eq(prospects.status, "dismissed"),
        ),
      )
      .returning({ id: prospects.id });
    revalidatePath("/leads/prospects");
    return { restored: rows.length };
  });
