"use server";

import crypto from "node:crypto";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { db } from "@/lib/db";
import { quoteLines, quotes } from "@/lib/db/schema";
import { canSendEmail, sendAsUser } from "@/features/mail-accounts/send";
import { renderPdfToBuffer } from "@/lib/pdf";
import {
  actionClient,
  ActionError,
  workspaceActionClient,
} from "@/lib/safe-action";
import { getQuote } from "./queries";
import {
  idSchema,
  type QuoteFormValues,
  quoteFormSchema,
  updateQuoteSchema,
  updateQuoteStatusSchema,
} from "./schemas";
import { computeQuote } from "./totals";
import { QuoteDocument } from "./pdf/quote-document";
import { orNull } from "@/lib/form-helpers";

function newShareToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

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

const sendQuoteSchema = z.object({
  id: z.uuid(),
  to: z.email(),
  subject: z.string().trim().min(1, "Required").max(200),
  body: z.string().trim().min(1, "Required").max(5000),
});

export const sendQuoteAction = workspaceActionClient
  .inputSchema(sendQuoteSchema)
  .action(async ({ parsedInput, ctx }) => {
    const sender = { userId: ctx.userId, workspaceId: ctx.workspaceId };
    if (!(await canSendEmail(sender))) {
      throw new ActionError(
        "Email is not set up. Connect your mailbox in Settings → Email.",
      );
    }

    const [existing] = await ctx.db
      .select({ id: quotes.id, number: quotes.number, status: quotes.status })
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

    // Re-fetch with relations for the PDF.
    const quote = await getQuote(parsedInput.id);
    if (!quote) throw new ActionError("Quote not found");

    const pdf = await renderPdfToBuffer(<QuoteDocument quote={quote} />);

    await sendAsUser(sender, {
      to: parsedInput.to,
      subject: parsedInput.subject,
      text: parsedInput.body,
      attachments: [
        { filename: `${quote.number}.pdf`, content: pdf },
      ],
    });

    const now = new Date();
    const update: Record<string, unknown> = { sentAt: now };
    // Only bump status if the quote was a draft.
    if (existing.status === "draft") update.status = "sent";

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
      verb: existing.status === "draft" ? "stage_changed" : "updated",
      objectType: "quote",
      objectId: parsedInput.id,
      metadata: {
        number: existing.number,
        sentTo: parsedInput.to,
        ...(existing.status === "draft" ? { from: "draft", to: "sent" } : {}),
      },
    });

    revalidatePath("/quotes");
    revalidatePath(`/quotes/${parsedInput.id}`);
    return { id: parsedInput.id };
  });

// --- Public share link ---------------------------------------------------

export const generateQuoteShareLinkAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [existing] = await ctx.db
      .select({ publicToken: quotes.publicToken })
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

    const token = existing.publicToken ?? newShareToken();

    if (!existing.publicToken) {
      await ctx.db
        .update(quotes)
        .set({ publicToken: token })
        .where(eq(quotes.id, parsedInput.id));
    }

    revalidatePath(`/quotes/${parsedInput.id}`);
    return { token };
  });

export const revokeQuoteShareLinkAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .update(quotes)
      .set({ publicToken: null, publicViewedAt: null })
      .where(
        and(
          eq(quotes.id, parsedInput.id),
          eq(quotes.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath(`/quotes/${parsedInput.id}`);
    return { ok: true };
  });

// --- Public actions (no auth — token is the credential) ------------------

const publicResponseSchema = z.object({
  token: z.string().min(16),
  note: z.string().trim().max(2000),
});

async function logPublicResponse(args: {
  workspaceId: string;
  quoteId: string;
  number: string;
  from: string;
  to: "accepted" | "rejected";
}) {
  const { activities } = await import("@/lib/db/schema");
  await db.insert(activities).values({
    workspaceId: args.workspaceId,
    actorId: null,
    verb: "stage_changed",
    objectType: "quote",
    objectId: args.quoteId,
    metadata: {
      number: args.number,
      from: args.from,
      to: args.to,
      via: "public_link",
    },
  });
}

export const publicAcceptQuoteAction = actionClient
  .inputSchema(publicResponseSchema)
  .action(async ({ parsedInput }) => {
    const [quote] = await db
      .select({
        id: quotes.id,
        workspaceId: quotes.workspaceId,
        number: quotes.number,
        status: quotes.status,
        validUntil: quotes.validUntil,
      })
      .from(quotes)
      .where(
        and(
          eq(quotes.publicToken, parsedInput.token),
          isNull(quotes.deletedAt),
        ),
      )
      .limit(1);

    if (!quote) throw new ActionError("Link is invalid or expired");
    if (quote.status === "accepted") return { id: quote.id };
    if (quote.status !== "sent" && quote.status !== "draft") {
      throw new ActionError("This quote can no longer be accepted");
    }
    if (quote.validUntil && quote.validUntil < new Date().toISOString().slice(0, 10)) {
      throw new ActionError("This quote has expired");
    }

    // Conditional on status so a concurrent reject/accept can't both win.
    const [accepted] = await db
      .update(quotes)
      .set({
        status: "accepted",
        acceptedAt: new Date(),
        publicResponseNote:
          parsedInput.note.trim() === "" ? null : parsedInput.note.trim(),
      })
      .where(
        and(eq(quotes.id, quote.id), inArray(quotes.status, ["sent", "draft"])),
      )
      .returning({ id: quotes.id });
    if (!accepted) throw new ActionError("This quote can no longer be accepted");

    await logPublicResponse({
      workspaceId: quote.workspaceId,
      quoteId: quote.id,
      number: quote.number,
      from: quote.status,
      to: "accepted",
    });

    revalidatePath(`/quotes/${quote.id}`);
    return { id: quote.id };
  });

export const publicRejectQuoteAction = actionClient
  .inputSchema(publicResponseSchema)
  .action(async ({ parsedInput }) => {
    const [quote] = await db
      .select({
        id: quotes.id,
        workspaceId: quotes.workspaceId,
        number: quotes.number,
        status: quotes.status,
      })
      .from(quotes)
      .where(
        and(
          eq(quotes.publicToken, parsedInput.token),
          isNull(quotes.deletedAt),
        ),
      )
      .limit(1);

    if (!quote) throw new ActionError("Link is invalid or expired");
    if (quote.status === "rejected") return { id: quote.id };
    if (quote.status !== "sent" && quote.status !== "draft") {
      throw new ActionError("This quote can no longer be declined");
    }

    const [rejected] = await db
      .update(quotes)
      .set({
        status: "rejected",
        rejectedAt: new Date(),
        publicResponseNote:
          parsedInput.note.trim() === "" ? null : parsedInput.note.trim(),
      })
      .where(
        and(eq(quotes.id, quote.id), inArray(quotes.status, ["sent", "draft"])),
      )
      .returning({ id: quotes.id });
    if (!rejected) throw new ActionError("This quote can no longer be declined");

    await logPublicResponse({
      workspaceId: quote.workspaceId,
      quoteId: quote.id,
      number: quote.number,
      from: quote.status,
      to: "rejected",
    });

    revalidatePath(`/quotes/${quote.id}`);
    return { id: quote.id };
  });

export const publicMarkQuoteViewedAction = actionClient
  .inputSchema(z.object({ token: z.string().min(16) }))
  .action(async ({ parsedInput }) => {
    await db
      .update(quotes)
      .set({ publicViewedAt: new Date() })
      .where(
        and(
          eq(quotes.publicToken, parsedInput.token),
          isNull(quotes.publicViewedAt),
        ),
      );
    return { ok: true };
  });
