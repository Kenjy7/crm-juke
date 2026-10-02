import "server-only";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { logActivity } from "@/lib/activity";
import { contacts, mailAccounts, outreach, outreachMessages } from "@/lib/db/schema";
import type { Booking } from "./calendly-rules";
import { ensureFunnelDeal, moveFunnelDeal } from "./funnel";
import { notify } from "./notify";

// What a Calendly booking does in the CRM: the lead moves to "Gesprek
// gepland", the meeting date becomes the next action, follow-up mail
// stops, and you get a notification. Runs with the service-role db (the
// webhook has no user); every write is scoped by the found workspaceId.

export async function recordBooking(b: Booking) {
  const [lead] = await db
    .select({
      id: contacts.id,
      workspaceId: contacts.workspaceId,
      firstName: contacts.firstName,
      lastName: contacts.lastName,
    })
    .from(contacts)
    .where(eq(sql`lower(${contacts.email})`, b.email))
    .limit(1);
  if (!lead) {
    console.warn("[outreach] booking from unknown address", { email: b.email, kind: b.kind });
    return { matched: false as const };
  }
  const workspaceId = lead.workspaceId;
  // Who hears about it: the mailbox owner (the only user in practice).
  const [account] = await db
    .select({ userId: mailAccounts.userId })
    .from(mailAccounts)
    .where(eq(mailAccounts.workspaceId, workspaceId))
    .limit(1);
  const who = [lead.firstName, lead.lastName].filter(Boolean).join(" ") || b.name || b.email;

  if (b.kind === "canceled") {
    await logActivity(db, {
      workspaceId,
      actorId: null,
      verb: "updated",
      objectType: "contact",
      objectId: lead.id,
      metadata: { booking: "canceled", event: b.eventName },
    });
    if (account) {
      await notify({
        workspaceId,
        userId: account.userId,
        type: "outreach_reply",
        title: `${who} annuleerde de afspraak`,
        body: b.eventName,
        link: `/contacts/${lead.id}`,
      });
    }
    return { matched: true as const };
  }

  // A booking answers the outreach: no follow-up may go out anymore.
  const [o] = await db
    .select({ id: outreach.id, status: outreach.status, sequenceStatus: outreach.sequenceStatus, prospectId: outreach.prospectId })
    .from(outreach)
    .where(and(eq(outreach.workspaceId, workspaceId), eq(outreach.contactId, lead.id)))
    .limit(1);
  if (o) {
    if (o.sequenceStatus === "active" || o.sequenceStatus === "paused") {
      await db
        .delete(outreachMessages)
        .where(and(eq(outreachMessages.outreachId, o.id), eq(outreachMessages.status, "approved")));
      await db
        .update(outreach)
        .set({
          ...(["sent", "queued", "draft_ready"].includes(o.status) ? { status: "replied" as const } : {}),
          sequenceStatus: "answered",
          repliedAt: new Date(),
        })
        .where(eq(outreach.id, o.id));
    }
    await db
      .update(outreach)
      .set({ nextActionAt: b.startTime, nextActionType: b.startTime ? "meeting" : null })
      .where(eq(outreach.id, o.id));
  }

  await ensureFunnelDeal(db, {
    workspaceId,
    contactId: lead.id,
    title: who,
    userId: account?.userId ?? null,
  });
  await moveFunnelDeal(db, {
    workspaceId,
    contactId: lead.id,
    stageName: "Gesprek gepland",
    userId: account?.userId ?? null,
  });
  await logActivity(db, {
    workspaceId,
    actorId: null,
    verb: "updated",
    objectType: "contact",
    objectId: lead.id,
    metadata: {
      booking: "created",
      event: b.eventName,
      starts_at: b.startTime?.toISOString() ?? null,
    },
  });
  if (account) {
    await notify({
      workspaceId,
      userId: account.userId,
      type: "outreach_reply",
      title: `${who} boekte een gesprek`,
      body: [b.eventName, b.startTime?.toLocaleString("nl-BE", { timeZone: "Europe/Brussels" })]
        .filter(Boolean)
        .join(" · "),
      link: `/contacts/${lead.id}`,
    });
  }
  console.info("[outreach] booking", { contactId: lead.id, startsAt: b.startTime?.toISOString() });
  return { matched: true as const };
}
