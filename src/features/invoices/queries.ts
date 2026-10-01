import "server-only";
import { and, asc, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, withRLS } from "@/lib/db";
import {
  companies,
  contacts,
  deals,
  invoiceLines,
  invoices,
  quotes,
  workspaces,
} from "@/lib/db/schema";

export async function listInvoices() {
  const user = await requireUser();

  return withRLS(user.id, async (tx) => {
    return tx
      .select({
        id: invoices.id,
        number: invoices.number,
        title: invoices.title,
        status: invoices.status,
        currency: invoices.currency,
        issueDate: invoices.issueDate,
        dueDate: invoices.dueDate,
        totalCents: invoices.totalCents,
        paidAt: invoices.paidAt,
        companyId: invoices.companyId,
        companyName: companies.name,
        dealId: invoices.dealId,
        dealTitle: deals.title,
        quoteId: invoices.quoteId,
        quoteNumber: quotes.number,
        createdAt: invoices.createdAt,
      })
      .from(invoices)
      .leftJoin(companies, eq(companies.id, invoices.companyId))
      .leftJoin(deals, eq(deals.id, invoices.dealId))
      .leftJoin(quotes, eq(quotes.id, invoices.quoteId))
      .where(isNull(invoices.deletedAt))
      .orderBy(desc(invoices.issueDate), desc(invoices.createdAt));
  });
}

export async function getInvoice(id: string) {
  const user = await requireUser();

  return withRLS(user.id, async (tx) => {
    const [invoice] = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, id), isNull(invoices.deletedAt)))
      .limit(1);

    if (!invoice) return null;

    const [lines, company, contact, deal, quote, workspace] = await Promise.all([
      tx
        .select()
        .from(invoiceLines)
        .where(eq(invoiceLines.invoiceId, invoice.id))
        .orderBy(asc(invoiceLines.position)),
      invoice.companyId
        ? tx
            .select()
            .from(companies)
            .where(eq(companies.id, invoice.companyId))
            .limit(1)
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
      invoice.contactId
        ? tx
            .select()
            .from(contacts)
            .where(eq(contacts.id, invoice.contactId))
            .limit(1)
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
      invoice.dealId
        ? tx
            .select()
            .from(deals)
            .where(eq(deals.id, invoice.dealId))
            .limit(1)
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
      invoice.quoteId
        ? tx
            .select({ id: quotes.id, number: quotes.number })
            .from(quotes)
            .where(eq(quotes.id, invoice.quoteId))
            .limit(1)
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
      tx
        .select()
        .from(workspaces)
        .where(eq(workspaces.id, invoice.workspaceId))
        .limit(1)
        .then((r) => r[0] ?? null),
    ]);

    return {
      ...invoice,
      lines,
      company,
      contact,
      deal,
      quote,
      workspace,
    };
  });
}

export type InvoiceWithRelations = NonNullable<
  Awaited<ReturnType<typeof getInvoice>>
>;

// Public lookup by share token — bypasses RLS because the token IS the
// auth. Used by /i/[token] and the customer portal. Returns null if the
// token is unknown, the invoice is soft-deleted, or the token is empty.
export async function getInvoiceByPublicToken(token: string) {
  if (!token || token.length < 16) return null;

  const [invoice] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.publicToken, token), isNull(invoices.deletedAt)))
    .limit(1);

  if (!invoice) return null;

  const [lines, company, contact, workspace, quote] = await Promise.all([
    db
      .select()
      .from(invoiceLines)
      .where(eq(invoiceLines.invoiceId, invoice.id))
      .orderBy(asc(invoiceLines.position)),
    invoice.companyId
      ? db
          .select()
          .from(companies)
          .where(
            and(
              eq(companies.id, invoice.companyId),
              eq(companies.workspaceId, invoice.workspaceId),
            ),
          )
          .limit(1)
          .then((r) => r[0] ?? null)
      : Promise.resolve(null),
    invoice.contactId
      ? db
          .select()
          .from(contacts)
          .where(
            and(
              eq(contacts.id, invoice.contactId),
              eq(contacts.workspaceId, invoice.workspaceId),
            ),
          )
          .limit(1)
          .then((r) => r[0] ?? null)
      : Promise.resolve(null),
    db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, invoice.workspaceId))
      .limit(1)
      .then((r) => r[0] ?? null),
    invoice.quoteId
      ? db
          .select({ id: quotes.id, number: quotes.number })
          .from(quotes)
          .where(
            and(
              eq(quotes.id, invoice.quoteId),
              eq(quotes.workspaceId, invoice.workspaceId),
            ),
          )
          .limit(1)
          .then((r) => r[0] ?? null)
      : Promise.resolve(null),
  ]);

  return {
    ...invoice,
    lines,
    company,
    contact,
    deal: null,
    workspace,
    quote,
  };
}

// Customer portal — bypasses RLS, gated only by the company's portal
// token. Returns the company plus all its visible quotes + invoices.
export async function getCompanyPortal(token: string) {
  if (!token || token.length < 16) return null;

  const [company] = await db
    .select()
    .from(companies)
    .where(and(eq(companies.portalToken, token), isNull(companies.deletedAt)))
    .limit(1);

  if (!company) return null;

  const [companyQuotes, companyInvoices, workspace] = await Promise.all([
    db
      .select()
      .from(quotes)
      .where(
        and(
          eq(quotes.companyId, company.id),
          eq(quotes.workspaceId, company.workspaceId),
          isNull(quotes.deletedAt),
          // Drafts are internal until they're sent.
          ne(quotes.status, "draft"),
        ),
      )
      .orderBy(desc(quotes.issueDate)),
    db
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.companyId, company.id),
          eq(invoices.workspaceId, company.workspaceId),
          isNull(invoices.deletedAt),
          // Drafts are internal until they're sent.
          ne(invoices.status, "draft"),
        ),
      )
      .orderBy(desc(invoices.issueDate)),
    db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, company.workspaceId))
      .limit(1)
      .then((r) => r[0] ?? null),
  ]);

  return {
    company,
    workspace,
    quotes: companyQuotes,
    invoices: companyInvoices,
  };
}

export async function getNextInvoiceNumber() {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const year = new Date().getFullYear();
    const prefix = `INV-${year}-`;

    // Latest matching number only — zero-padded suffix means lex order
    // matches numeric order, so we avoid scanning the whole invoice table.
    const [row] = await tx
      .select({ number: invoices.number })
      .from(invoices)
      .where(sql`${invoices.number} like ${`${prefix}%`}`)
      .orderBy(desc(invoices.number))
      .limit(1);

    const last = row
      ? Number.parseInt(row.number.slice(prefix.length), 10)
      : 0;
    const next = (Number.isFinite(last) ? last : 0) + 1;
    return `${prefix}${String(next).padStart(3, "0")}`;
  });
}
