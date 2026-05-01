"use server";

import { and, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { timeEntries } from "@/lib/db/schema";
import { parseAmountToCents } from "@/lib/format";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  idSchema,
  parseHoursToMinutes,
  type TimeEntryFormValues,
  timeEntryFormSchema,
  updateTimeEntrySchema,
} from "./schemas";

function toRow(input: TimeEntryFormValues, userId: string) {
  const minutes = parseHoursToMinutes(input.hours);
  if (minutes === null || minutes <= 0) {
    throw new ActionError("Invalid hours");
  }
  const rate = input.hourlyRate.trim() === "" ? 0n : parseAmountToCents(input.hourlyRate) ?? 0n;
  return {
    userId,
    dealId: input.dealId,
    date: input.date,
    minutes,
    description: input.description.trim(),
    hourlyRateCents: rate,
  };
}

export const createTimeEntryAction = workspaceActionClient
  .inputSchema(timeEntryFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .insert(timeEntries)
      .values({ ...toRow(parsedInput, ctx.userId), workspaceId: ctx.workspaceId })
      .returning({ id: timeEntries.id, dealId: timeEntries.dealId });

    if (!row) throw new ActionError("Failed to create time entry");

    revalidatePath("/time");
    revalidatePath(`/deals/${row.dealId}`);
    return { id: row.id };
  });

export const updateTimeEntryAction = workspaceActionClient
  .inputSchema(updateTimeEntrySchema)
  .action(async ({ parsedInput, ctx }) => {
    const { id, ...rest } = parsedInput;

    const [existing] = await ctx.db
      .select({ invoicedAt: timeEntries.invoicedAt })
      .from(timeEntries)
      .where(
        and(
          eq(timeEntries.id, id),
          eq(timeEntries.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);

    if (!existing) throw new ActionError("Time entry not found");
    if (existing.invoicedAt) {
      throw new ActionError("Can't edit an entry that's already invoiced");
    }

    const [row] = await ctx.db
      .update(timeEntries)
      .set(toRow(rest, ctx.userId))
      .where(
        and(
          eq(timeEntries.id, id),
          eq(timeEntries.workspaceId, ctx.workspaceId),
        ),
      )
      .returning({ id: timeEntries.id, dealId: timeEntries.dealId });

    if (!row) throw new ActionError("Time entry not found");

    revalidatePath("/time");
    revalidatePath(`/deals/${row.dealId}`);
    return { id: row.id };
  });

export const deleteTimeEntryAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .delete(timeEntries)
      .where(
        and(
          eq(timeEntries.id, parsedInput.id),
          eq(timeEntries.workspaceId, ctx.workspaceId),
          isNull(timeEntries.invoicedAt),
        ),
      )
      .returning({ id: timeEntries.id, dealId: timeEntries.dealId });

    if (!row) {
      throw new ActionError(
        "Couldn't delete — entry may already be invoiced.",
      );
    }

    revalidatePath("/time");
    revalidatePath(`/deals/${row.dealId}`);
    return { id: row.id };
  });

// Mark a set of entries as invoiced (called after creating an invoice with hour lines).
export async function markEntriesInvoiced(
  tx: Parameters<
    Parameters<typeof workspaceActionClient.action>[0]
  >[0]["ctx"]["db"],
  entryIds: string[],
  invoiceId: string,
) {
  if (entryIds.length === 0) return;
  await tx
    .update(timeEntries)
    .set({ invoicedAt: new Date(), invoiceId })
    .where(inArray(timeEntries.id, entryIds));
}
