import "server-only";
import { and, isNotNull, lt } from "drizzle-orm";
import { db } from "@/lib/db";
import { companies, contacts, deals, invoices, quotes } from "@/lib/db/schema";

const RETENTION_DAYS = 30;

export type PurgeReport = {
  cutoff: string;
  companies: number;
  contacts: number;
  deals: number;
  quotes: number;
  invoices: number;
};

/**
 * Hard-delete soft-deleted rows older than `RETENTION_DAYS`. Runs across all
 * workspaces — intended to be invoked from a cron route, not from a user
 * action. Skips RLS by using the service-role connection (`db`, not `withRLS`)
 * because crons aren't tied to a user session.
 */
export async function purgeOldTrash(): Promise<PurgeReport> {
  const cutoff = new Date();
  cutoff.setUTCDate(cutoff.getUTCDate() - RETENTION_DAYS);

  // Run each table delete in parallel; failures don't cascade because each
  // statement is its own transaction.
  const [
    companyRows,
    contactRows,
    dealRows,
    quoteRows,
    invoiceRows,
  ] = await Promise.all([
    db
      .delete(companies)
      .where(
        and(isNotNull(companies.deletedAt), lt(companies.deletedAt, cutoff)),
      )
      .returning({ id: companies.id }),
    db
      .delete(contacts)
      .where(
        and(isNotNull(contacts.deletedAt), lt(contacts.deletedAt, cutoff)),
      )
      .returning({ id: contacts.id }),
    db
      .delete(deals)
      .where(and(isNotNull(deals.deletedAt), lt(deals.deletedAt, cutoff)))
      .returning({ id: deals.id }),
    db
      .delete(quotes)
      .where(and(isNotNull(quotes.deletedAt), lt(quotes.deletedAt, cutoff)))
      .returning({ id: quotes.id }),
    db
      .delete(invoices)
      .where(
        and(isNotNull(invoices.deletedAt), lt(invoices.deletedAt, cutoff)),
      )
      .returning({ id: invoices.id }),
  ]);

  return {
    cutoff: cutoff.toISOString(),
    companies: companyRows.length,
    contacts: contactRows.length,
    deals: dealRows.length,
    quotes: quoteRows.length,
    invoices: invoiceRows.length,
  };
}
