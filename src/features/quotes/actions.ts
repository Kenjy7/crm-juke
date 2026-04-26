"use server";

import { and, desc, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { quoteLines, quotes } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  idSchema,
  type QuoteFormValues,
  quoteFormSchema,
  updateQuoteSchema,
  updateQuoteStatusSchema,
} from "./schemas";
import { computeQuote } from "./totals";

const orNull = (v: string) => (v.trim() === "" ? null : v.trim());

async function nextQuoteNumber(
  tx: Parameters<Parameters<typeof workspaceActionClient.action>[0]>[0]["ctx"]["db"],
): Promise<string> {
  const rows = await tx
    .select({ number: quotes.number })
    .from(quotes)
    .orderBy(desc(quotes.createdAt));

  const year = new Date().getFullYear();
  const prefix = `Q-${year}-`;
  const used = rows
    .map((r: { number: string }) => r.number)
    .filter((n: string) => n.startsWith(prefix))
    .map((n: string) => Number.parseInt(n.slice(prefix.length), 10))
    .filter((n: number) => Number.isFinite(n));
  const next = (used.length > 0 ? Math.max(...used) : 0) + 1;
  return `${prefix}${String(next).padStart(3, "0")}`;
}

function quoteHeaderRow(input: QuoteFormValues, totals: ReturnType<typeof computeQuote>) {
  return {
    title: input.title.trim() === "" ? null : input.title.trim(),
    status: input.status,
    currency: input.currency,
    issueDate: input.issueDate,
    validUntil: orNull(input.validUntil),
    companyId: orNull(input.companyId),
    contactId: orNull(input.contactId),
    dealId: orNull(input.dealId),
    notes: input.notes.trim() === "" ? null : input.notes.trim(),
    subtotalCents: totals.subtotalCents,
    vatCents: totals.vatCents,
    totalCents: totals.totalCents,
  };
}

function lineRows(quoteId: string, totals: ReturnType<typeof computeQuote>) {
  return totals.lines.map((line, index) => ({
    quoteId,
    position: index,
    description: line.description.trim(),
    quantity: line.quantity.toString(),
    unitPriceCents: line.unitPriceCents,
    vatRate: line.vatRate.toString(),
  }));
}

export const createQuoteAction = workspaceActionClient
  .inputSchema(quoteFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const totals = computeQuote(parsedInput.lines);
    if (totals.lines.length === 0) {
      throw new ActionError("Add at least one valid line");
    }

    const number = await nextQuoteNumber(ctx.db);

    const [row] = await ctx.db
      .insert(quotes)
      .values({
        ...quoteHeaderRow(parsedInput, totals),
        number,
        workspaceId: ctx.workspaceId,
      })
      .returning({ id: quotes.id, number: quotes.number });

    if (!row) throw new ActionError("Failed to create quote");

    await ctx.db.insert(quoteLines).values(lineRows(row.id, totals));

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "created",
      objectType: "quote",
      objectId: row.id,
      metadata: { number: row.number, total: totals.totalCents.toString() },
    });

    revalidatePath("/quotes");
    return { id: row.id, number: row.number };
  });

export const updateQuoteAction = workspaceActionClient
  .inputSchema(updateQuoteSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { id, ...rest } = parsedInput;
    const totals = computeQuote(rest.lines);
    if (totals.lines.length === 0) {
      throw new ActionError("Add at least one valid line");
    }

    const [existing] = await ctx.db
      .select({ id: quotes.id, status: quotes.status, number: quotes.number })
      .from(quotes)
      .where(
        and(
          eq(quotes.id, id),
          eq(quotes.workspaceId, ctx.workspaceId),
          isNull(quotes.deletedAt),
        ),
      )
      .limit(1);

    if (!existing) throw new ActionError("Quote not found");

    const [row] = await ctx.db
      .update(quotes)
      .set(quoteHeaderRow(rest, totals))
      .where(
        and(
          eq(quotes.id, id),
          eq(quotes.workspaceId, ctx.workspaceId),
          isNull(quotes.deletedAt),
        ),
      )
      .returning({ id: quotes.id });

    if (!row) throw new ActionError("Quote not found");

    // Replace all lines — simpler than diffing and order changes are common.
    await ctx.db.delete(quoteLines).where(eq(quoteLines.quoteId, id));
    await ctx.db.insert(quoteLines).values(lineRows(id, totals));

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "updated",
      objectType: "quote",
      objectId: row.id,
      metadata: { number: existing.number },
    });

    revalidatePath("/quotes");
    revalidatePath(`/quotes/${row.id}`);
    return { id: row.id };
  });

export const updateQuoteStatusAction = workspaceActionClient
  .inputSchema(updateQuoteStatusSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [existing] = await ctx.db
      .select({ status: quotes.status, number: quotes.number })
      .from(quotes)
      .where(
        and(
          eq(quotes.id, parsedInput.id),
          eq(quotes.workspaceId, ctx.workspaceId),
          isNull(quotes.deletedAt),
        ),
      )
      .limit(1);

    if (!existing) throw new ActionError("Quote not found");
    if (existing.status === parsedInput.status) {
      return { id: parsedInput.id };
    }

    const now = new Date();
    const update: Record<string, unknown> = { status: parsedInput.status };
    if (parsedInput.status === "sent") update.sentAt = now;
    if (parsedInput.status === "accepted") update.acceptedAt = now;
    if (parsedInput.status === "rejected") update.rejectedAt = now;

    await ctx.db
      .update(quotes)
      .set(update)
      .where(
        and(
          eq(quotes.id, parsedInput.id),
          eq(quotes.workspaceId, ctx.workspaceId),
        ),
      );

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "stage_changed",
      objectType: "quote",
      objectId: parsedInput.id,
      metadata: {
        number: existing.number,
        from: existing.status,
        to: parsedInput.status,
      },
    });

    revalidatePath("/quotes");
    revalidatePath(`/quotes/${parsedInput.id}`);
    return { id: parsedInput.id };
  });

export const softDeleteQuoteAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .update(quotes)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(quotes.id, parsedInput.id),
          eq(quotes.workspaceId, ctx.workspaceId),
          isNull(quotes.deletedAt),
        ),
      )
      .returning({ id: quotes.id, number: quotes.number });

    if (!row) throw new ActionError("Quote not found");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "deleted",
      objectType: "quote",
      objectId: row.id,
      metadata: { number: row.number },
    });

    revalidatePath("/quotes");
    return { id: row.id };
  });
