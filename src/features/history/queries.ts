import "server-only";
import { and, desc, eq, inArray, isNull, or, type SQL } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { requireUser } from "@/lib/auth";
import { type Tx, withRLS } from "@/lib/db";
import {
  attachments,
  contacts,
  emailMessages,
  invoices,
  meetings,
  notes,
  quotes,
} from "@/lib/db/schema";
import type { AttachmentCategory } from "@/features/attachments/schemas";
import type { Note } from "@/lib/db/schema";
import type { InvoiceStatus } from "@/features/invoices/schemas";
import type { QuoteStatus } from "@/features/quotes/schemas";

export type HistoryItem =
  | { type: "note"; at: Date; id: string; note: Note }
  | {
      type: "email";
      at: Date;
      id: string;
      direction: "inbound" | "outbound";
      subject: string | null;
      fromEmail: string;
      fromName: string | null;
      toEmails: string[];
      body: string | null;
    }
  | {
      type: "meeting";
      at: Date;
      id: string;
      title: string;
      location: string | null;
      endsAt: Date;
      allDay: boolean;
    }
  | {
      type: "quote";
      at: Date;
      id: string;
      number: string;
      title: string | null;
      status: QuoteStatus;
      totalCents: bigint;
      currency: string;
    }
  | {
      type: "invoice";
      at: Date;
      id: string;
      number: string;
      title: string | null;
      status: InvoiceStatus;
      totalCents: bigint;
      currency: string;
    }
  | {
      type: "file";
      at: Date;
      id: string;
      fileName: string;
      category: AttachmentCategory;
      sizeBytes: number;
    };

export type HistoryScope = { contactId: string } | { companyId: string };

const MAX_PER_SOURCE = 100;

/**
 * Everything that happened with a customer, newest first: logged calls and
 * messages, notes, e-mail, meetings, quotes, invoices and uploaded files.
 *
 * A company's history also covers its contacts — a call with someone at the
 * company belongs in the company's story too.
 */
export async function listHistoryFor(
  scope: HistoryScope,
): Promise<HistoryItem[]> {
  const user = await requireUser();
  return withRLS(user.id, (tx) => buildHistory(tx, scope));
}

/** The query itself, without auth — so it can be driven directly in tests. */
export async function buildHistory(
  tx: Tx,
  scope: HistoryScope,
): Promise<HistoryItem[]> {
  {
    const companyId = "companyId" in scope ? scope.companyId : null;

    const contactIds = companyId
      ? (
          await tx
            .select({ id: contacts.id })
            .from(contacts)
            .where(
              and(
                eq(contacts.companyId, companyId),
                isNull(contacts.deletedAt),
              ),
            )
        ).map((r) => r.id)
      : [(scope as { contactId: string }).contactId];

    // Matches a row that points at this contact, or at any contact of this
    // company, or at the company itself.
    const linked = (
      contactCol: PgColumn,
      companyCol: PgColumn,
    ): SQL | undefined => {
      const conditions: (SQL | undefined)[] = [];
      if (contactIds.length > 0)
        conditions.push(inArray(contactCol, contactIds));
      if (companyId) conditions.push(eq(companyCol, companyId));
      if (conditions.length === 0) return undefined;
      return conditions.length === 1 ? conditions[0] : or(...conditions);
    };

    const noteWhere = linked(notes.contactId, notes.companyId);
    const emailWhere = linked(emailMessages.contactId, emailMessages.companyId);
    const meetingWhere = linked(meetings.contactId, meetings.companyId);
    const quoteWhere = linked(quotes.contactId, quotes.companyId);
    const invoiceWhere = linked(invoices.contactId, invoices.companyId);

    // Attachments are keyed by (entity, entityId) rather than by FK.
    const attachmentTargets: { entity: "contact" | "company"; id: string }[] = [
      ...contactIds.map((id) => ({ entity: "contact" as const, id })),
      ...(companyId ? [{ entity: "company" as const, id: companyId }] : []),
    ];

    const [noteRows, emailRows, meetingRows, quoteRows, invoiceRows, fileRows] =
      await Promise.all([
        noteWhere
          ? tx
              .select()
              .from(notes)
              .where(noteWhere)
              .orderBy(desc(notes.occurredAt))
              .limit(MAX_PER_SOURCE)
          : [],
        emailWhere
          ? tx
              .select({
                id: emailMessages.id,
                direction: emailMessages.direction,
                subject: emailMessages.subject,
                fromEmail: emailMessages.fromEmail,
                fromName: emailMessages.fromName,
                toEmails: emailMessages.toEmails,
                textBody: emailMessages.textBody,
                sentAt: emailMessages.sentAt,
              })
              .from(emailMessages)
              .where(emailWhere)
              .orderBy(desc(emailMessages.sentAt))
              .limit(MAX_PER_SOURCE)
          : [],
        meetingWhere
          ? tx
              .select()
              .from(meetings)
              .where(and(meetingWhere, isNull(meetings.cancelledAt)))
              .orderBy(desc(meetings.startsAt))
              .limit(MAX_PER_SOURCE)
          : [],
        quoteWhere
          ? tx
              .select({
                id: quotes.id,
                number: quotes.number,
                title: quotes.title,
                status: quotes.status,
                totalCents: quotes.totalCents,
                currency: quotes.currency,
                issueDate: quotes.issueDate,
                createdAt: quotes.createdAt,
              })
              .from(quotes)
              .where(and(quoteWhere, isNull(quotes.deletedAt)))
              .orderBy(desc(quotes.issueDate))
              .limit(MAX_PER_SOURCE)
          : [],
        invoiceWhere
          ? tx
              .select({
                id: invoices.id,
                number: invoices.number,
                title: invoices.title,
                status: invoices.status,
                totalCents: invoices.totalCents,
                currency: invoices.currency,
                issueDate: invoices.issueDate,
                createdAt: invoices.createdAt,
              })
              .from(invoices)
              .where(and(invoiceWhere, isNull(invoices.deletedAt)))
              .orderBy(desc(invoices.issueDate))
              .limit(MAX_PER_SOURCE)
          : [],
        attachmentTargets.length > 0
          ? tx
              .select()
              .from(attachments)
              .where(
                or(
                  ...attachmentTargets.map((t) =>
                    and(
                      eq(attachments.entity, t.entity),
                      eq(attachments.entityId, t.id),
                    ),
                  ),
                ),
              )
              .orderBy(desc(attachments.createdAt))
              .limit(MAX_PER_SOURCE)
          : [],
      ]);

    const items: HistoryItem[] = [
      ...noteRows.map(
        (n): HistoryItem => ({
          type: "note",
          at: n.occurredAt,
          id: n.id,
          note: n,
        }),
      ),
      ...emailRows.map(
        (e): HistoryItem => ({
          type: "email",
          at: e.sentAt,
          id: e.id,
          direction: e.direction,
          subject: e.subject,
          fromEmail: e.fromEmail,
          fromName: e.fromName,
          toEmails: e.toEmails,
          body: e.textBody,
        }),
      ),
      ...meetingRows.map(
        (m): HistoryItem => ({
          type: "meeting",
          at: m.startsAt,
          id: m.id,
          title: m.title,
          location: m.location,
          endsAt: m.endsAt,
          allDay: m.allDay,
        }),
      ),
      ...quoteRows.map(
        (q): HistoryItem => ({
          type: "quote",
          at: new Date(`${q.issueDate}T00:00:00`),
          id: q.id,
          number: q.number,
          title: q.title,
          status: q.status,
          totalCents: q.totalCents,
          currency: q.currency,
        }),
      ),
      ...invoiceRows.map(
        (i): HistoryItem => ({
          type: "invoice",
          at: new Date(`${i.issueDate}T00:00:00`),
          id: i.id,
          number: i.number,
          title: i.title,
          status: i.status,
          totalCents: i.totalCents,
          currency: i.currency,
        }),
      ),
      ...fileRows.map(
        (f): HistoryItem => ({
          type: "file",
          at: f.createdAt,
          id: f.id,
          fileName: f.fileName,
          category: f.category,
          sizeBytes: f.sizeBytes,
        }),
      ),
    ];

    return items.sort((a, b) => b.at.getTime() - a.at.getTime());
  }
}
