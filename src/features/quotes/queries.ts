import "server-only";
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, withRLS } from "@/lib/db";
import {
  companies,
  contacts,
  deals,
  quoteLines,
  quotes,
  workspaces,
} from "@/lib/db/schema";

export async function listQuotes() {
  const user = await requireUser();

  return withRLS(user.id, async (tx) => {
    return tx
      .select({
        id: quotes.id,
        number: quotes.number,
        title: quotes.title,
        status: quotes.status,
        currency: quotes.currency,
        issueDate: quotes.issueDate,
        validUntil: quotes.validUntil,
        totalCents: quotes.totalCents,
        companyId: quotes.companyId,
        companyName: companies.name,
        dealId: quotes.dealId,
        dealTitle: deals.title,
        createdAt: quotes.createdAt,
      })
      .from(quotes)
      .leftJoin(companies, eq(companies.id, quotes.companyId))
      .leftJoin(deals, eq(deals.id, quotes.dealId))
      .where(isNull(quotes.deletedAt))
      .orderBy(desc(quotes.issueDate), desc(quotes.createdAt));
  });
}

export async function getQuote(id: string) {
  const user = await requireUser();

  return withRLS(user.id, async (tx) => {
    const [quote] = await tx
      .select()
      .from(quotes)
      .where(and(eq(quotes.id, id), isNull(quotes.deletedAt)))
      .limit(1);

    if (!quote) return null;

    const [lines, company, contact, deal, workspace] = await Promise.all([
      tx
        .select()
        .from(quoteLines)
        .where(eq(quoteLines.quoteId, quote.id))
        .orderBy(asc(quoteLines.position)),
      quote.companyId
        ? tx
            .select()
            .from(companies)
            .where(eq(companies.id, quote.companyId))
            .limit(1)
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
      quote.contactId
        ? tx
            .select()
            .from(contacts)
            .where(eq(contacts.id, quote.contactId))
            .limit(1)
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
      quote.dealId
        ? tx
            .select()
            .from(deals)
            .where(eq(deals.id, quote.dealId))
            .limit(1)
            .then((r) => r[0] ?? null)
        : Promise.resolve(null),
      tx
        .select()
        .from(workspaces)
        .where(eq(workspaces.id, quote.workspaceId))
        .limit(1)
        .then((r) => r[0] ?? null),
    ]);

    return {
      ...quote,
      lines,
      company,
      contact,
      deal,
      workspace,
    };
  });
}

export type QuoteWithRelations = NonNullable<
  Awaited<ReturnType<typeof getQuote>>
>;

// Public lookup by share token — bypasses RLS because the token IS the auth.
// Returns null if token is unknown, quote is soft-deleted, or token is empty.
export async function getQuoteByPublicToken(token: string) {
  if (!token || token.length < 16) return null;

  const [quote] = await db
    .select()
    .from(quotes)
    .where(and(eq(quotes.publicToken, token), isNull(quotes.deletedAt)))
    .limit(1);

  if (!quote) return null;

  const [lines, company, contact, workspace] = await Promise.all([
    db
      .select()
      .from(quoteLines)
      .where(eq(quoteLines.quoteId, quote.id))
      .orderBy(asc(quoteLines.position)),
    quote.companyId
      ? db
          .select()
          .from(companies)
          .where(
            and(
              eq(companies.id, quote.companyId),
              eq(companies.workspaceId, quote.workspaceId),
            ),
          )
          .limit(1)
          .then((r) => r[0] ?? null)
      : Promise.resolve(null),
    quote.contactId
      ? db
          .select()
          .from(contacts)
          .where(
            and(
              eq(contacts.id, quote.contactId),
              eq(contacts.workspaceId, quote.workspaceId),
            ),
          )
          .limit(1)
          .then((r) => r[0] ?? null)
      : Promise.resolve(null),
    db
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, quote.workspaceId))
      .limit(1)
      .then((r) => r[0] ?? null),
  ]);

  return {
    ...quote,
    lines,
    company,
    contact,
    deal: null,
    workspace,
  };
}

export type PublicQuote = NonNullable<
  Awaited<ReturnType<typeof getQuoteByPublicToken>>
>;

export async function getNextQuoteNumber() {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const year = new Date().getFullYear();
    const prefix = `Q-${year}-`;

    // Suffix is zero-padded to 3+ digits, so lexicographic sort matches
    // numeric sort. Pull only the latest row, derive the sequence locally.
    // Beats fetching every quote in the workspace just to compute a max.
    const [row] = await tx
      .select({ number: quotes.number })
      .from(quotes)
      .where(sql`${quotes.number} like ${`${prefix}%`}`)
      .orderBy(desc(quotes.number))
      .limit(1);

    const last = row
      ? Number.parseInt(row.number.slice(prefix.length), 10)
      : 0;
    const next = (Number.isFinite(last) ? last : 0) + 1;
    return `${prefix}${String(next).padStart(3, "0")}`;
  });
}
