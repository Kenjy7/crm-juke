"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { contacts, meetingAttendees, meetings } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  idSchema,
  type MeetingFormValues,
  meetingFormSchema,
  parseAttendeeEmails,
  updateMeetingSchema,
} from "./schemas";

const orNull = (v: string) => (v.trim() === "" ? null : v.trim());

function toRow(input: MeetingFormValues) {
  const startsAt = new Date(input.startsAt);
  const endsAt = new Date(input.endsAt);
  if (Number.isNaN(startsAt.getTime()) || Number.isNaN(endsAt.getTime())) {
    throw new ActionError("Invalid date/time");
  }
  if (endsAt <= startsAt) {
    throw new ActionError("End time must be after start time");
  }
  return {
    title: input.title.trim(),
    description: orNull(input.description),
    location: orNull(input.location),
    conferenceUrl: orNull(input.conferenceUrl),
    startsAt,
    endsAt,
    allDay: input.allDay,
    contactId: orNull(input.contactId),
    companyId: orNull(input.companyId),
    dealId: orNull(input.dealId),
  };
}

async function syncAttendees(
  tx: Parameters<Parameters<typeof workspaceActionClient.action>[0]>[0]["ctx"]["db"],
  workspaceId: string,
  meetingId: string,
  rawEmails: string,
  contactId: string | null,
) {
  await tx
    .delete(meetingAttendees)
    .where(eq(meetingAttendees.meetingId, meetingId));

  const parsed = parseAttendeeEmails(rawEmails);
  const seen = new Set<string>();
  const rows: {
    meetingId: string;
    workspaceId: string;
    contactId: string | null;
    email: string;
    name: string | null;
  }[] = [];

  for (const a of parsed) {
    if (seen.has(a.email)) continue;
    seen.add(a.email);
    rows.push({
      meetingId,
      workspaceId,
      contactId: null,
      email: a.email,
      name: a.name,
    });
  }

  // If a primary contact is linked and not already in the list, add them.
  if (contactId) {
    const [c] = await tx
      .select({ email: contacts.email, firstName: contacts.firstName, lastName: contacts.lastName })
      .from(contacts)
      .where(eq(contacts.id, contactId))
      .limit(1);
    if (c?.email && !seen.has(c.email.toLowerCase())) {
      rows.unshift({
        meetingId,
        workspaceId,
        contactId,
        email: c.email.toLowerCase(),
        name: [c.firstName, c.lastName].filter(Boolean).join(" ") || null,
      });
    }
  }

  if (rows.length > 0) {
    await tx.insert(meetingAttendees).values(rows);
  }
}

export const createMeetingAction = workspaceActionClient
  .inputSchema(meetingFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const row = toRow(parsedInput);

    const [created] = await ctx.db
      .insert(meetings)
      .values({
        ...row,
        workspaceId: ctx.workspaceId,
        organizerId: ctx.userId,
      })
      .returning({ id: meetings.id });

    if (!created) throw new ActionError("Failed to create meeting");

    await syncAttendees(
      ctx.db,
      ctx.workspaceId,
      created.id,
      parsedInput.attendeeEmails,
      row.contactId,
    );

    if (row.contactId) {
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "created",
        objectType: "contact",
        objectId: row.contactId,
        metadata: { meeting: parsedInput.title, startsAt: row.startsAt.toISOString() },
      });
    }

    revalidatePath("/calendar");
    return { id: created.id };
  });

export const updateMeetingAction = workspaceActionClient
  .inputSchema(updateMeetingSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { id, attendeeEmails, ...rest } = parsedInput;
    const row = toRow({ ...rest, attendeeEmails });

    await ctx.db
      .update(meetings)
      .set(row)
      .where(
        and(
          eq(meetings.id, id),
          eq(meetings.workspaceId, ctx.workspaceId),
        ),
      );

    await syncAttendees(
      ctx.db,
      ctx.workspaceId,
      id,
      attendeeEmails,
      row.contactId,
    );

    revalidatePath("/calendar");
    revalidatePath(`/calendar/${id}`);
    return { id };
  });

export const cancelMeetingAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .update(meetings)
      .set({ cancelledAt: new Date() })
      .where(
        and(
          eq(meetings.id, parsedInput.id),
          eq(meetings.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/calendar");
    return { id: parsedInput.id };
  });
