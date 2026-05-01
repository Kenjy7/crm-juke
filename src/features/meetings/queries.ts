import "server-only";
import { and, asc, desc, eq, gte, isNull, lt } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import {
  companies,
  contacts,
  deals,
  meetingAttendees,
  meetings,
} from "@/lib/db/schema";

export async function listMeetings(opts?: { from?: Date; to?: Date }) {
  const user = await requireUser();
  return withRLS(user.id, (tx) => {
    const conditions = [isNull(meetings.cancelledAt)];
    if (opts?.from) conditions.push(gte(meetings.startsAt, opts.from));
    if (opts?.to) conditions.push(lt(meetings.startsAt, opts.to));

    return tx
      .select({
        id: meetings.id,
        title: meetings.title,
        startsAt: meetings.startsAt,
        endsAt: meetings.endsAt,
        allDay: meetings.allDay,
        location: meetings.location,
        contactId: meetings.contactId,
        contactFirstName: contacts.firstName,
        contactLastName: contacts.lastName,
        companyId: meetings.companyId,
        companyName: companies.name,
        dealId: meetings.dealId,
        dealTitle: deals.title,
      })
      .from(meetings)
      .leftJoin(contacts, eq(contacts.id, meetings.contactId))
      .leftJoin(companies, eq(companies.id, meetings.companyId))
      .leftJoin(deals, eq(deals.id, meetings.dealId))
      .where(and(...conditions))
      .orderBy(asc(meetings.startsAt));
  });
}

export async function listMeetingsFor(opts: {
  contactId?: string;
  companyId?: string;
  dealId?: string;
}) {
  const user = await requireUser();
  return withRLS(user.id, (tx) => {
    const conditions = [isNull(meetings.cancelledAt)];
    if (opts.contactId) conditions.push(eq(meetings.contactId, opts.contactId));
    if (opts.companyId) conditions.push(eq(meetings.companyId, opts.companyId));
    if (opts.dealId) conditions.push(eq(meetings.dealId, opts.dealId));
    return tx
      .select()
      .from(meetings)
      .where(and(...conditions))
      .orderBy(desc(meetings.startsAt));
  });
}

export async function getMeeting(id: string) {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [m] = await tx
      .select()
      .from(meetings)
      .where(eq(meetings.id, id))
      .limit(1);
    if (!m) return null;
    const attendees = await tx
      .select()
      .from(meetingAttendees)
      .where(eq(meetingAttendees.meetingId, m.id))
      .orderBy(asc(meetingAttendees.createdAt));
    return { ...m, attendees };
  });
}
