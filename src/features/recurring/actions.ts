"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import {
  recurringInvoiceLines,
  recurringInvoices,
} from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import { computeInvoice } from "@/features/invoices/totals";
import { runRecurringInvoiceGeneration } from "./generator";
import {
  idSchema,
  recurringFormSchema,
  type RecurringFormValues,
  runNowSchema,
  setStatusSchema,
  updateRecurringSchema,
} from "./schemas";

const orNull = (v: string) => (v.trim() === "" ? null : v.trim());

function templateRow(
  input: RecurringFormValues,
  totals: ReturnType<typeof computeInvoice>,
) {
  return {
    title: orNull(input.title),
    status: input.status,
    interval: input.interval,
    intervalCount: input.intervalCount,
    currency: input.currency,
    paymentTerms: orNull(input.paymentTerms),
    dueDays: input.dueDays,
    companyId: orNull(input.companyId),
    contactId: orNull(input.contactId),
    dealId: orNull(input.dealId),
    notes: orNull(input.notes),
    startDate: input.startDate,
    endDate: input.endDate.trim() === "" ? null : input.endDate,
    nextRunDate: input.nextRunDate,
    autoSend: input.autoSend,
    subtotalCents: totals.subtotalCents,
    vatCents: totals.vatCents,
    totalCents: totals.totalCents,
  };
}

function lineRows(
  recurringInvoiceId: string,
  totals: ReturnType<typeof computeInvoice>,
) {
  return totals.lines.map((line, index) => ({
    recurringInvoiceId,
    position: index,
    description: line.description.trim(),
    quantity: line.quantity.toString(),
    unitPriceCents: line.unitPriceCents,
    vatRate: line.vatRate.toString(),
  }));
}

export const createRecurringAction = workspaceActionClient
  .inputSchema(recurringFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const totals = computeInvoice(parsedInput.lines);
    if (totals.lines.length === 0) {
      throw new ActionError("Add at least one valid line");
    }

    const [row] = await ctx.db
      .insert(recurringInvoices)
      .values({
        ...templateRow(parsedInput, totals),
        workspaceId: ctx.workspaceId,
      })
      .returning({ id: recurringInvoices.id });

    if (!row) throw new ActionError("Failed to create recurring invoice");

    await ctx.db
      .insert(recurringInvoiceLines)
      .values(lineRows(row.id, totals));

    revalidatePath("/recurring");
    return { id: row.id };
  });

export const updateRecurringAction = workspaceActionClient
  .inputSchema(updateRecurringSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { id, ...rest } = parsedInput;
    const totals = computeInvoice(rest.lines);
    if (totals.lines.length === 0) {
      throw new ActionError("Add at least one valid line");
    }

    const [existing] = await ctx.db
      .select({ id: recurringInvoices.id })
      .from(recurringInvoices)
      .where(
        and(
          eq(recurringInvoices.id, id),
          eq(recurringInvoices.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);

    if (!existing) throw new ActionError("Recurring invoice not found");

    await ctx.db
      .update(recurringInvoices)
      .set(templateRow(rest, totals))
      .where(
        and(
          eq(recurringInvoices.id, id),
          eq(recurringInvoices.workspaceId, ctx.workspaceId),
        ),
      );

    await ctx.db
      .delete(recurringInvoiceLines)
      .where(eq(recurringInvoiceLines.recurringInvoiceId, id));
    await ctx.db.insert(recurringInvoiceLines).values(lineRows(id, totals));

    revalidatePath("/recurring");
    revalidatePath(`/recurring/${id}`);
    return { id };
  });

export const setRecurringStatusAction = workspaceActionClient
  .inputSchema(setStatusSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .update(recurringInvoices)
      .set({ status: parsedInput.status })
      .where(
        and(
          eq(recurringInvoices.id, parsedInput.id),
          eq(recurringInvoices.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/recurring");
    revalidatePath(`/recurring/${parsedInput.id}`);
    return { id: parsedInput.id };
  });

export const deleteRecurringAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .delete(recurringInvoices)
      .where(
        and(
          eq(recurringInvoices.id, parsedInput.id),
          eq(recurringInvoices.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/recurring");
    return { id: parsedInput.id };
  });

export const runRecurringNowAction = workspaceActionClient
  .inputSchema(runNowSchema)
  .action(async ({ parsedInput, ctx }) => {
    const result = await runRecurringInvoiceGeneration({
      workspaceId: ctx.workspaceId,
      ids: [parsedInput.id],
    });

    if (result.errors.length > 0) {
      throw new ActionError(result.errors[0]!.message);
    }
    if (result.issued.length === 0) {
      throw new ActionError("Nothing was issued");
    }

    const issued = result.issued[0]!;

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "created",
      objectType: "invoice",
      objectId: issued.invoiceId,
      metadata: {
        number: issued.number,
        manualRecurringRun: parsedInput.id,
      },
    });

    revalidatePath("/recurring");
    revalidatePath(`/recurring/${parsedInput.id}`);
    revalidatePath("/invoices");
    return { invoiceId: issued.invoiceId, number: issued.number };
  });
