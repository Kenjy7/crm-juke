import "server-only";
import { and, asc, count, desc, eq, inArray } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import {
  companies,
  contacts,
  deals,
  ticketMessages,
  tickets,
} from "@/lib/db/schema";
import type { TicketStatus } from "./schemas";

// "unresolved" is the working queue: everything that still needs someone on
// our side to act, which is open + pending.
export type TicketStatusFilter = TicketStatus | "unresolved" | "all";

const UNRESOLVED: TicketStatus[] = ["open", "pending"];

export async function listTickets(
  opts: { status?: TicketStatusFilter; assigneeId?: string } = {},
) {
  const user = await requireUser();
  return withRLS(user.id, (tx) => {
    const conditions = [];
    if (opts.status === "unresolved") {
      conditions.push(inArray(tickets.status, UNRESOLVED));
    } else if (opts.status && opts.status !== "all") {
      conditions.push(eq(tickets.status, opts.status));
    }
    if (opts.assigneeId) {
      conditions.push(eq(tickets.assigneeId, opts.assigneeId));
    }

    return tx
      .select({
        id: tickets.id,
        number: tickets.number,
        subject: tickets.subject,
        status: tickets.status,
        priority: tickets.priority,
        assigneeId: tickets.assigneeId,
        dueDate: tickets.dueDate,
        lastMessageAt: tickets.lastMessageAt,
        createdAt: tickets.createdAt,
        contactId: tickets.contactId,
        contactFirstName: contacts.firstName,
        contactLastName: contacts.lastName,
        companyId: tickets.companyId,
        companyName: companies.name,
      })
      .from(tickets)
      .leftJoin(contacts, eq(contacts.id, tickets.contactId))
      .leftJoin(companies, eq(companies.id, tickets.companyId))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(tickets.lastMessageAt))
      .limit(300);
  });
}

export type TicketRow = Awaited<ReturnType<typeof listTickets>>[number];

export async function countTicketsByStatus(): Promise<
  Record<TicketStatus, number>
> {
  const user = await requireUser();
  const rows = await withRLS(user.id, (tx) =>
    tx
      .select({ status: tickets.status, value: count() })
      .from(tickets)
      .groupBy(tickets.status),
  );

  const out: Record<TicketStatus, number> = {
    open: 0,
    pending: 0,
    resolved: 0,
    closed: 0,
  };
  for (const r of rows) out[r.status] = r.value;
  return out;
}

export async function getTicket(id: string) {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [row] = await tx
      .select({
        ticket: tickets,
        contactFirstName: contacts.firstName,
        contactLastName: contacts.lastName,
        contactEmail: contacts.email,
        companyName: companies.name,
        dealTitle: deals.title,
      })
      .from(tickets)
      .leftJoin(contacts, eq(contacts.id, tickets.contactId))
      .leftJoin(companies, eq(companies.id, tickets.companyId))
      .leftJoin(deals, eq(deals.id, tickets.dealId))
      .where(eq(tickets.id, id))
      .limit(1);

    if (!row) return null;

    const messages = await tx
      .select()
      .from(ticketMessages)
      .where(eq(ticketMessages.ticketId, id))
      .orderBy(asc(ticketMessages.createdAt));

    return { ...row, messages };
  });
}
