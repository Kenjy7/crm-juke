import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import {
  companies,
  contacts,
  deals,
  recurringInvoiceLines,
  recurringInvoices,
} from "@/lib/db/schema";

export async function listRecurring() {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    return tx
      .select({
        id: recurringInvoices.id,
        title: recurringInvoices.title,
        status: recurringInvoices.status,
        interval: recurringInvoices.interval,
        intervalCount: recurringInvoices.intervalCount,
        currency: recurringInvoices.currency,
        nextRunDate: recurringInvoices.nextRunDate,
        endDate: recurringInvoices.endDate,
        totalCents: recurringInvoices.totalCents,
        autoSend: recurringInvoices.autoSend,
        issuedCount: recurringInvoices.issuedCount,
        companyId: recurringInvoices.companyId,
        companyName: companies.name,
        dealId: recurringInvoices.dealId,
        dealTitle: deals.title,
        createdAt: recurringInvoices.createdAt,
      })
      .from(recurringInvoices)
      .leftJoin(companies, eq(companies.id, recurringInvoices.companyId))
      .leftJoin(deals, eq(deals.id, recurringInvoices.dealId))
      .orderBy(asc(recurringInvoices.nextRunDate), desc(recurringInvoices.createdAt));
  });
}

export async function getRecurring(id: string) {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [row] = await tx
      .select()
      .from(recurringInvoices)
      .where(eq(recurringInvoices.id, id))
      .limit(1);
    if (!row) return null;

    const [lines, company, contact, deal] = await Promise.all([
      tx
        .select()
        .from(recurringInvoiceLines)
        .where(eq(recurringInvoiceLines.recurringInvoiceId, row.id))
        .orderBy(asc(recurringInvoiceLines.position)),
      row.companyId
        ? tx
            .select()
            .from(companies)
            .where(eq(companies.id, row.companyId))
            .limit(1)
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
      row.contactId
        ? tx
            .select()
            .from(contacts)
            .where(eq(contacts.id, row.contactId))
            .limit(1)
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
      row.dealId
        ? tx
            .select()
            .from(deals)
            .where(and(eq(deals.id, row.dealId)))
            .limit(1)
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
    ]);

    return { ...row, lines, company, contact, deal };
  });
}

export type RecurringWithRelations = NonNullable<
  Awaited<ReturnType<typeof getRecurring>>
>;
