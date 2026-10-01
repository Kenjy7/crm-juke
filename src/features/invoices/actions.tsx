"use server";

import crypto from "node:crypto";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import {
  deals,
  invoiceLines,
  invoices,
  quoteLines,
  quotes,
  timeEntries,
  workspaces,
} from "@/lib/db/schema";
import { canSendEmail, sendAsUser } from "@/features/mail-accounts/send";
import { renderPdfToBuffer } from "@/lib/pdf";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import { env } from "@/env";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { InvoiceDocument } from "./pdf/invoice-document";
import { getInvoice } from "./queries";
import {
  fromQuoteSchema,
  idSchema,
  type InvoiceFormValues,
  invoiceFormSchema,
  updateInvoiceSchema,
  updateInvoiceStatusSchema,
} from "./schemas";
import { computeInvoice } from "./totals";
import { orNull } from "@/lib/form-helpers";

async function nextInvoiceNumber(
  tx: Parameters<
    Parameters<typeof workspaceActionClient.action>[0]
  >[0]["ctx"]["db"],
): Promise<string> {
  const rows = await tx
    .select({ number: invoices.number })
    .from(invoices)
    .orderBy(desc(invoices.createdAt));

  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const used = rows
    .map((r: { number: string }) => r.number)
    .filter((n: string) => n.startsWith(prefix))
    .map((n: string) => Number.parseInt(n.slice(prefix.length), 10))
    .filter((n: number) => Number.isFinite(n));
  const next = (used.length > 0 ? Math.max(...used) : 0) + 1;
  return `${prefix}${String(next).padStart(3, "0")}`;
}

function invoiceHeaderRow(
  input: InvoiceFormValues,
  totals: ReturnType<typeof computeInvoice>,
) {
  return {
    title: input.title.trim() === "" ? null : input.title.trim(),
    status: input.status,
    currency: input.currency,
    issueDate: input.issueDate,
    dueDate: input.dueDate,
    paymentTerms:
      input.paymentTerms.trim() === "" ? null : input.paymentTerms.trim(),
    companyId: orNull(input.companyId),
    contactId: orNull(input.contactId),
    dealId: orNull(input.dealId),
    quoteId: orNull(input.quoteId),
    notes: input.notes.trim() === "" ? null : input.notes.trim(),
    subtotalCents: totals.subtotalCents,
    vatCents: totals.vatCents,
    totalCents: totals.totalCents,
  };
}

function lineRows(
  invoiceId: string,
  totals: ReturnType<typeof computeInvoice>,
) {
  return totals.lines.map((line, index) => ({
    invoiceId,
    position: index,
    description: line.description.trim(),
    quantity: line.quantity.toString(),
    unitPriceCents: line.unitPriceCents,
    vatRate: line.vatRate.toString(),
  }));
}

export const createInvoiceAction = workspaceActionClient
  .inputSchema(invoiceFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const totals = computeInvoice(parsedInput.lines);
    if (totals.lines.length === 0) {
      throw new ActionError("Add at least one valid line");
    }

    const number = await nextInvoiceNumber(ctx.db);

    const [row] = await ctx.db
      .insert(invoices)
      .values({
        ...invoiceHeaderRow(parsedInput, totals),
        number,
        workspaceId: ctx.workspaceId,
      })
      .returning({ id: invoices.id, number: invoices.number });

    if (!row) throw new ActionError("Failed to create invoice");

    await ctx.db.insert(invoiceLines).values(lineRows(row.id, totals));

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "created",
      objectType: "invoice",
      objectId: row.id,
      metadata: {
        number: row.number,
        total: totals.totalCents.toString(),
      },
    });

    revalidatePath("/invoices");
    return { id: row.id, number: row.number };
  });

export const updateInvoiceAction = workspaceActionClient
  .inputSchema(updateInvoiceSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { id, ...rest } = parsedInput;
    const totals = computeInvoice(rest.lines);
    if (totals.lines.length === 0) {
      throw new ActionError("Add at least one valid line");
    }

    const [existing] = await ctx.db
      .select({
        id: invoices.id,
        status: invoices.status,
        number: invoices.number,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.id, id),
          eq(invoices.workspaceId, ctx.workspaceId),
          isNull(invoices.deletedAt),
        ),
      )
      .limit(1);

    if (!existing) throw new ActionError("Invoice not found");

    const [row] = await ctx.db
      .update(invoices)
      .set(invoiceHeaderRow(rest, totals))
      .where(
        and(
          eq(invoices.id, id),
          eq(invoices.workspaceId, ctx.workspaceId),
          isNull(invoices.deletedAt),
        ),
      )
      .returning({ id: invoices.id });

    if (!row) throw new ActionError("Invoice not found");

    // Replace all lines — simpler than diffing and order changes are common.
    await ctx.db.delete(invoiceLines).where(eq(invoiceLines.invoiceId, id));
    await ctx.db.insert(invoiceLines).values(lineRows(id, totals));

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "updated",
      objectType: "invoice",
      objectId: row.id,
      metadata: { number: existing.number },
    });

    revalidatePath("/invoices");
    revalidatePath(`/invoices/${row.id}`);
    return { id: row.id };
  });

export const updateInvoiceStatusAction = workspaceActionClient
  .inputSchema(updateInvoiceStatusSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [existing] = await ctx.db
      .select({ status: invoices.status, number: invoices.number })
      .from(invoices)
      .where(
        and(
          eq(invoices.id, parsedInput.id),
          eq(invoices.workspaceId, ctx.workspaceId),
          isNull(invoices.deletedAt),
        ),
      )
      .limit(1);

    if (!existing) throw new ActionError("Invoice not found");
    if (existing.status === parsedInput.status) {
      return { id: parsedInput.id };
    }

    const now = new Date();
    const update: Record<string, unknown> = { status: parsedInput.status };
    if (parsedInput.status === "sent") update.sentAt = now;
    if (parsedInput.status === "paid") update.paidAt = now;
    if (parsedInput.status === "cancelled") update.cancelledAt = now;

    await ctx.db
      .update(invoices)
      .set(update)
      .where(
        and(
          eq(invoices.id, parsedInput.id),
          eq(invoices.workspaceId, ctx.workspaceId),
        ),
      );

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "stage_changed",
      objectType: "invoice",
      objectId: parsedInput.id,
      metadata: {
        number: existing.number,
        from: existing.status,
        to: parsedInput.status,
      },
    });

    revalidatePath("/invoices");
    revalidatePath(`/invoices/${parsedInput.id}`);
    return { id: parsedInput.id };
  });

export const softDeleteInvoiceAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    // Issued invoices are accounting records (and get purged from the
    // trash after 30 days) — only owners/admins may delete them. Members
    // can still discard their own drafts.
    const isAdmin = ctx.role === "owner" || ctx.role === "admin";
    const [row] = await ctx.db
      .update(invoices)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(invoices.id, parsedInput.id),
          eq(invoices.workspaceId, ctx.workspaceId),
          isNull(invoices.deletedAt),
          isAdmin ? undefined : eq(invoices.status, "draft"),
        ),
      )
      .returning({ id: invoices.id, number: invoices.number });

    if (!row) {
      throw new ActionError(
        isAdmin
          ? "Invoice not found"
          : "Only owners and admins can delete invoices that are no longer drafts",
      );
    }

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "deleted",
      objectType: "invoice",
      objectId: row.id,
      metadata: { number: row.number },
    });

    revalidatePath("/invoices");
    return { id: row.id };
  });

export const invoiceFromQuoteAction = workspaceActionClient
  .inputSchema(fromQuoteSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [quote] = await ctx.db
      .select()
      .from(quotes)
      .where(
        and(
          eq(quotes.id, parsedInput.quoteId),
          eq(quotes.workspaceId, ctx.workspaceId),
          isNull(quotes.deletedAt),
        ),
      )
      .limit(1);

    if (!quote) throw new ActionError("Quote not found");

    const lines = await ctx.db
      .select()
      .from(quoteLines)
      .where(eq(quoteLines.quoteId, quote.id))
      .orderBy(asc(quoteLines.position));

    if (lines.length === 0) {
      throw new ActionError("Quote has no lines to invoice");
    }

    const number = await nextInvoiceNumber(ctx.db);
    const today = new Date().toISOString().slice(0, 10);

    const [row] = await ctx.db
      .insert(invoices)
      .values({
        workspaceId: ctx.workspaceId,
        number,
        title: quote.title,
        status: "draft",
        currency: quote.currency,
        issueDate: today,
        dueDate: parsedInput.dueDate,
        paymentTerms:
          parsedInput.paymentTerms.trim() === ""
            ? null
            : parsedInput.paymentTerms.trim(),
        companyId: quote.companyId,
        contactId: quote.contactId,
        dealId: quote.dealId,
        quoteId: quote.id,
        notes: quote.notes,
        subtotalCents: quote.subtotalCents,
        vatCents: quote.vatCents,
        totalCents: quote.totalCents,
      })
      .returning({ id: invoices.id, number: invoices.number });

    if (!row) throw new ActionError("Failed to create invoice");

    await ctx.db.insert(invoiceLines).values(
      lines.map((l, index) => ({
        invoiceId: row.id,
        position: index,
        description: l.description,
        quantity: l.quantity,
        unitPriceCents: l.unitPriceCents,
        vatRate: l.vatRate,
      })),
    );

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "created",
      objectType: "invoice",
      objectId: row.id,
      metadata: {
        number: row.number,
        fromQuote: quote.number,
        total: quote.totalCents.toString(),
      },
    });

    revalidatePath("/invoices");
    revalidatePath(`/quotes/${quote.id}`);
    return { id: row.id, number: row.number };
  });

const sendInvoiceSchema = z.object({
  id: z.uuid(),
  to: z.email(),
  subject: z.string().trim().min(1, "Required").max(200),
  body: z.string().trim().min(1, "Required").max(5000),
});

export const sendInvoiceAction = workspaceActionClient
  .inputSchema(sendInvoiceSchema)
  .action(async ({ parsedInput, ctx }) => {
    const sender = { userId: ctx.userId, workspaceId: ctx.workspaceId };
    if (!(await canSendEmail(sender))) {
      throw new ActionError(
        "Email is not set up. Connect your mailbox in Settings → Email.",
      );
    }

    const [existing] = await ctx.db
      .select({
        id: invoices.id,
        number: invoices.number,
        status: invoices.status,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.id, parsedInput.id),
          eq(invoices.workspaceId, ctx.workspaceId),
          isNull(invoices.deletedAt),
        ),
      )
      .limit(1);

    if (!existing) throw new ActionError("Invoice not found");

    const invoice = await getInvoice(parsedInput.id);
    if (!invoice) throw new ActionError("Invoice not found");

    const pdf = await renderPdfToBuffer(<InvoiceDocument invoice={invoice} />);

    await sendAsUser(sender, {
      to: parsedInput.to,
      subject: parsedInput.subject,
      text: parsedInput.body,
      attachments: [
        { filename: `${invoice.number}.pdf`, content: pdf },
      ],
    });

    const now = new Date();
    const update: Record<string, unknown> = { sentAt: now };
    if (existing.status === "draft") update.status = "sent";

    await ctx.db
      .update(invoices)
      .set(update)
      .where(
        and(
          eq(invoices.id, parsedInput.id),
          eq(invoices.workspaceId, ctx.workspaceId),
        ),
      );

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: existing.status === "draft" ? "stage_changed" : "updated",
      objectType: "invoice",
      objectId: parsedInput.id,
      metadata: {
        number: existing.number,
        sentTo: parsedInput.to,
        ...(existing.status === "draft" ? { from: "draft", to: "sent" } : {}),
      },
    });

    revalidatePath("/invoices");
    revalidatePath(`/invoices/${parsedInput.id}`);
    return { id: parsedInput.id };
  });

// --- Public share link ---------------------------------------------------

function newShareToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export const generateInvoiceShareLinkAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [existing] = await ctx.db
      .select({ publicToken: invoices.publicToken, number: invoices.number })
      .from(invoices)
      .where(
        and(
          eq(invoices.id, parsedInput.id),
          eq(invoices.workspaceId, ctx.workspaceId),
          isNull(invoices.deletedAt),
        ),
      )
      .limit(1);

    if (!existing) throw new ActionError("Invoice not found");

    const token = existing.publicToken ?? newShareToken();
    if (!existing.publicToken) {
      await ctx.db
        .update(invoices)
        .set({ publicToken: token })
        .where(eq(invoices.id, parsedInput.id));
    }

    revalidatePath(`/invoices/${parsedInput.id}`);
    return { token };
  });

export const revokeInvoiceShareLinkAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .update(invoices)
      .set({ publicToken: null, publicViewedAt: null })
      .where(
        and(
          eq(invoices.id, parsedInput.id),
          eq(invoices.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath(`/invoices/${parsedInput.id}`);
    return { id: parsedInput.id };
  });

// --- Stripe payment link --------------------------------------------------

export const createStripePaymentLinkAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    if (!isStripeConfigured()) {
      throw new ActionError(
        "Stripe is not configured. Set STRIPE_SECRET_KEY in env.",
      );
    }

    const invoice = await getInvoice(parsedInput.id);
    if (!invoice) throw new ActionError("Invoice not found");
    if (invoice.status === "paid") {
      throw new ActionError("Invoice is already paid");
    }
    if (invoice.status === "cancelled") {
      throw new ActionError("Invoice is cancelled");
    }
    if (invoice.lines.length === 0) {
      throw new ActionError("Invoice has no lines");
    }
    if (invoice.stripePaymentLinkUrl) {
      return { id: invoice.id, url: invoice.stripePaymentLinkUrl };
    }

    const stripe = getStripe();
    const successUrl = `${env.NEXT_PUBLIC_APP_URL}/invoices/${invoice.id}?paid=1`;
    const cancelUrl = `${env.NEXT_PUBLIC_APP_URL}/invoices/${invoice.id}`;

    // Bancontact is EUR-only. SEPA debit is also EUR-only.
    const currency = invoice.currency.toUpperCase();
    const paymentMethods: ("card" | "bancontact" | "sepa_debit")[] = ["card"];
    if (currency === "EUR") {
      paymentMethods.push("bancontact", "sepa_debit");
    }

    // Single lump-sum line item using the invoice gross total — guarantees
    // the Stripe-collected amount matches the invoice exactly. Per-line
    // gross prices would round differently than our cents math.
    const totalCents = Number(invoice.totalCents);
    if (!Number.isFinite(totalCents) || totalCents <= 0) {
      throw new ActionError("Invoice total must be positive");
    }

    const itemName = invoice.title
      ? `${invoice.title} — ${invoice.number}`
      : `Invoice ${invoice.number}`;

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: paymentMethods,
      customer_email: invoice.contact?.email ?? undefined,
      success_url: successUrl,
      cancel_url: cancelUrl,
      client_reference_id: invoice.id,
      metadata: {
        invoiceId: invoice.id,
        invoiceNumber: invoice.number,
        workspaceId: invoice.workspaceId,
      },
      payment_intent_data: {
        description: `Invoice ${invoice.number}`,
        metadata: {
          invoiceId: invoice.id,
          invoiceNumber: invoice.number,
          workspaceId: invoice.workspaceId,
        },
      },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: invoice.currency.toLowerCase(),
            unit_amount: totalCents,
            product_data: { name: itemName.slice(0, 250) },
          },
        },
      ],
    });

    if (!session.url) {
      throw new ActionError("Stripe did not return a checkout URL");
    }

    await ctx.db
      .update(invoices)
      .set({
        stripeCheckoutSessionId: session.id,
        stripePaymentLinkUrl: session.url,
      })
      .where(
        and(
          eq(invoices.id, invoice.id),
          eq(invoices.workspaceId, ctx.workspaceId),
        ),
      );

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "updated",
      objectType: "invoice",
      objectId: invoice.id,
      metadata: { number: invoice.number, action: "stripe_link_created" },
    });

    revalidatePath(`/invoices/${invoice.id}`);
    return { id: invoice.id, url: session.url };
  });

export const revokeStripePaymentLinkAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [existing] = await ctx.db
      .select({
        id: invoices.id,
        number: invoices.number,
        sessionId: invoices.stripeCheckoutSessionId,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.id, parsedInput.id),
          eq(invoices.workspaceId, ctx.workspaceId),
          isNull(invoices.deletedAt),
        ),
      )
      .limit(1);

    if (!existing) throw new ActionError("Invoice not found");

    if (existing.sessionId && isStripeConfigured()) {
      try {
        await getStripe().checkout.sessions.expire(existing.sessionId);
      } catch {
        // Session may already be expired or completed — clearing the link
        // locally is still correct, so swallow Stripe-side errors.
      }
    }

    await ctx.db
      .update(invoices)
      .set({
        stripeCheckoutSessionId: null,
        stripePaymentLinkUrl: null,
      })
      .where(
        and(
          eq(invoices.id, parsedInput.id),
          eq(invoices.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath(`/invoices/${parsedInput.id}`);
    return { id: parsedInput.id };
  });

// --- Create invoice from unbilled time entries ---------------------------

export const invoiceFromHoursAction = workspaceActionClient
  .inputSchema(z.object({ dealId: z.uuid() }))
  .action(async ({ parsedInput, ctx }) => {
    const [deal] = await ctx.db
      .select()
      .from(deals)
      .where(
        and(
          eq(deals.id, parsedInput.dealId),
          eq(deals.workspaceId, ctx.workspaceId),
          isNull(deals.deletedAt),
        ),
      )
      .limit(1);

    if (!deal) throw new ActionError("Deal not found");

    const entries = await ctx.db
      .select()
      .from(timeEntries)
      .where(
        and(eq(timeEntries.dealId, deal.id), isNull(timeEntries.invoicedAt)),
      )
      .orderBy(timeEntries.date);

    if (entries.length === 0) {
      throw new ActionError("No unbilled hours on this deal.");
    }

    const [workspace] = await ctx.db
      .select({ defaultVatRate: workspaces.defaultVatRate })
      .from(workspaces)
      .where(eq(workspaces.id, ctx.workspaceId))
      .limit(1);

    const vatRate = workspace?.defaultVatRate ?? "21.00";
    const rateNum = Number(vatRate);

    const number = await nextInvoiceNumber(ctx.db);
    const today = new Date().toISOString().slice(0, 10);
    const due = new Date();
    due.setDate(due.getDate() + 30);
    const dueIso = due.toISOString().slice(0, 10);

    let subtotal = 0n;
    let vatTotal = 0n;

    const lineValues = entries.map((entry, index) => {
      const lineSubtotal =
        (BigInt(entry.minutes) * entry.hourlyRateCents) / 60n;
      const lineVat = BigInt(
        Math.round(Number(lineSubtotal) * (rateNum / 100)),
      );
      subtotal += lineSubtotal;
      vatTotal += lineVat;
      return {
        position: index,
        description: entry.description,
        quantity: (entry.minutes / 60).toFixed(3),
        unitPriceCents: entry.hourlyRateCents,
        vatRate,
      };
    });

    const [row] = await ctx.db
      .insert(invoices)
      .values({
        workspaceId: ctx.workspaceId,
        number,
        title: `${deal.title} — billable hours`,
        status: "draft",
        currency: deal.currency,
        issueDate: today,
        dueDate: dueIso,
        paymentTerms: "Net 30",
        companyId: deal.companyId,
        contactId: deal.contactId,
        dealId: deal.id,
        subtotalCents: subtotal,
        vatCents: vatTotal,
        totalCents: subtotal + vatTotal,
      })
      .returning({ id: invoices.id, number: invoices.number });

    if (!row) throw new ActionError("Failed to create invoice");

    await ctx.db
      .insert(invoiceLines)
      .values(lineValues.map((l) => ({ ...l, invoiceId: row.id })));

    await ctx.db
      .update(timeEntries)
      .set({ invoicedAt: new Date(), invoiceId: row.id })
      .where(
        inArray(
          timeEntries.id,
          entries.map((e) => e.id),
        ),
      );

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "created",
      objectType: "invoice",
      objectId: row.id,
      metadata: {
        number: row.number,
        fromHours: entries.length,
        total: (subtotal + vatTotal).toString(),
      },
    });

    revalidatePath("/invoices");
    revalidatePath("/time");
    revalidatePath(`/deals/${deal.id}`);
    return { id: row.id, number: row.number, entryCount: entries.length };
  });
