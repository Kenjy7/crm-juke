import "server-only";
import { and, asc, eq, lte } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  invoiceLines,
  invoices,
  recurringInvoiceLines,
  recurringInvoices,
} from "@/lib/db/schema";
import { logActivity } from "@/lib/activity";
import { computeInvoice } from "@/features/invoices/totals";
import { addDays, addInterval, todayIso } from "./dates";

type GenerateResult = {
  total: number;
  issued: { id: string; invoiceId: string; number: string }[];
  ended: string[];
  errors: { id: string; message: string }[];
};

async function nextInvoiceNumberAdmin(workspaceId: string): Promise<string> {
  const rows = await db
    .select({ number: invoices.number })
    .from(invoices)
    .where(eq(invoices.workspaceId, workspaceId));

  const year = new Date().getFullYear();
  const prefix = `INV-${year}-`;
  const used = rows
    .map((r) => r.number)
    .filter((n) => n.startsWith(prefix))
    .map((n) => Number.parseInt(n.slice(prefix.length), 10))
    .filter((n) => Number.isFinite(n));
  const next = (used.length > 0 ? Math.max(...used) : 0) + 1;
  return `${prefix}${String(next).padStart(3, "0")}`;
}

// Cron entrypoint — issue invoices for every active template whose
// nextRunDate has arrived. Runs with the admin db client (bypasses RLS).
export async function runRecurringInvoiceGeneration(opts?: {
  workspaceId?: string;
  ids?: string[];
}): Promise<GenerateResult> {
  const result: GenerateResult = {
    total: 0,
    issued: [],
    ended: [],
    errors: [],
  };

  const today = todayIso();

  const conditions = [eq(recurringInvoices.status, "active")];
  if (opts?.workspaceId) {
    conditions.push(eq(recurringInvoices.workspaceId, opts.workspaceId));
  }
  if (!opts?.ids) {
    conditions.push(lte(recurringInvoices.nextRunDate, today));
  }

  const candidates = opts?.ids
    ? await db
        .select()
        .from(recurringInvoices)
        .where(and(...conditions))
    : await db
        .select()
        .from(recurringInvoices)
        .where(and(...conditions))
        .orderBy(asc(recurringInvoices.nextRunDate));

  const filtered = opts?.ids
    ? candidates.filter((c) => opts.ids!.includes(c.id))
    : candidates;

  result.total = filtered.length;

  for (const template of filtered) {
    try {
      const lines = await db
        .select()
        .from(recurringInvoiceLines)
        .where(
          eq(recurringInvoiceLines.recurringInvoiceId, template.id),
        )
        .orderBy(asc(recurringInvoiceLines.position));

      if (lines.length === 0) {
        result.errors.push({ id: template.id, message: "No lines on template" });
        continue;
      }

      const totals = computeInvoice(
        lines.map((l) => ({
          description: l.description,
          quantity: String(l.quantity),
          unitPrice: (Number(l.unitPriceCents) / 100).toFixed(2),
          vatRate: String(l.vatRate),
        })),
      );

      const number = await nextInvoiceNumberAdmin(template.workspaceId);
      const issueDate = today;
      const dueDate = addDays(issueDate, template.dueDays);

      const [row] = await db
        .insert(invoices)
        .values({
          workspaceId: template.workspaceId,
          number,
          title: template.title,
          status: "draft",
          currency: template.currency,
          issueDate,
          dueDate,
          paymentTerms: template.paymentTerms,
          companyId: template.companyId,
          contactId: template.contactId,
          dealId: template.dealId,
          notes: template.notes,
          subtotalCents: totals.subtotalCents,
          vatCents: totals.vatCents,
          totalCents: totals.totalCents,
          recurringInvoiceId: template.id,
        })
        .returning({ id: invoices.id, number: invoices.number });

      if (!row) {
        result.errors.push({ id: template.id, message: "Insert failed" });
        continue;
      }

      await db.insert(invoiceLines).values(
        totals.lines.map((line, index) => ({
          invoiceId: row.id,
          position: index,
          description: line.description.trim(),
          quantity: line.quantity.toString(),
          unitPriceCents: line.unitPriceCents,
          vatRate: line.vatRate.toString(),
        })),
      );

      // Advance the template. End it if we've passed its endDate.
      const newNext = addInterval(
        template.nextRunDate,
        template.interval,
        template.intervalCount,
      );
      const reachedEnd = template.endDate && newNext > template.endDate;

      await db
        .update(recurringInvoices)
        .set({
          nextRunDate: newNext,
          lastRunAt: new Date(),
          issuedCount: template.issuedCount + 1,
          status: reachedEnd ? "ended" : template.status,
        })
        .where(eq(recurringInvoices.id, template.id));

      if (reachedEnd) result.ended.push(template.id);

      await logActivity(db, {
        workspaceId: template.workspaceId,
        actorId: null,
        verb: "created",
        objectType: "invoice",
        objectId: row.id,
        metadata: {
          number: row.number,
          fromRecurring: template.id,
          total: totals.totalCents.toString(),
        },
      });

      result.issued.push({
        id: template.id,
        invoiceId: row.id,
        number: row.number,
      });
    } catch (e) {
      result.errors.push({
        id: template.id,
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }

  return result;
}
