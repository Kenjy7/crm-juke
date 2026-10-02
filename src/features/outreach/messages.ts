import "server-only";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { Db, Tx } from "@/lib/db";
import { emailMessages, outreach, outreachMessages } from "@/lib/db/schema";

/** Logs a mail that just went out, next to its email_messages row. */
export async function recordSentMail(
  db: Db | Tx,
  m: {
    workspaceId: string;
    contactId: string;
    outreachId: string;
    emailMessageId: string;
    messageId: string | null;
    subject: string;
    body: string;
    step: number;
    sentAt: Date;
    userId: string;
  },
) {
  await db.insert(outreachMessages).values({
    workspaceId: m.workspaceId,
    contactId: m.contactId,
    outreachId: m.outreachId,
    direction: "out",
    channel: "email",
    status: "sent",
    subject: m.subject,
    body: m.body,
    messageId: m.messageId,
    sentAt: m.sentAt,
    step: m.step,
    emailMessageId: m.emailMessageId,
    userId: m.userId,
  });
}

/**
 * Logs a reply the mailbox sync already stored. Safe to call more than
 * once for the same mail: the email_messages link is unique.
 */
export async function recordReceivedMail(
  db: Db | Tx,
  m: { workspaceId: string; contactId: string | null; outreachId: string; emailMessageId: string },
) {
  const [mail] = await db
    .select({
      subject: emailMessages.subject,
      textBody: emailMessages.textBody,
      messageId: emailMessages.messageId,
      inReplyTo: emailMessages.inReplyTo,
      sentAt: emailMessages.sentAt,
      contactId: emailMessages.contactId,
    })
    .from(emailMessages)
    .where(eq(emailMessages.id, m.emailMessageId))
    .limit(1);
  if (!mail) return;
  await db
    .insert(outreachMessages)
    .values({
      workspaceId: m.workspaceId,
      contactId: m.contactId ?? mail.contactId,
      outreachId: m.outreachId,
      direction: "in",
      channel: "email",
      status: "received",
      subject: mail.subject,
      body: mail.textBody,
      messageId: mail.messageId,
      inReplyTo: mail.inReplyTo,
      sentAt: mail.sentAt,
      emailMessageId: m.emailMessageId,
    })
    .onConflictDoNothing();
}

export type OutreachSummary = {
  sequenceStatus: (typeof outreach.$inferSelect)["sequenceStatus"];
  nextActionAt: Date | null;
  nextActionType: (typeof outreach.$inferSelect)["nextActionType"];
  /** Mails of the sequence that went out (out of MAILS_PER_SEQUENCE). */
  mailsSent: number;
  /** Every outgoing contact moment that happened, on any channel. */
  contactMoments: number;
  lastContactAt: Date | null;
};

/**
 * Counter and next step per lead. Derived from outreach_messages on every
 * read, so it can't drift from the history it summarises.
 */
export async function getOutreachSummaries(db: Db | Tx, workspaceId: string, contactIds: string[]) {
  const out = new Map<string, OutreachSummary>();
  if (contactIds.length === 0) return out;

  const [sequences, counts] = await Promise.all([
    db
      .select({
        contactId: outreach.contactId,
        sequenceStatus: outreach.sequenceStatus,
        nextActionAt: outreach.nextActionAt,
        nextActionType: outreach.nextActionType,
      })
      .from(outreach)
      .where(and(eq(outreach.workspaceId, workspaceId), inArray(outreach.contactId, contactIds))),
    db
      .select({
        contactId: outreachMessages.contactId,
        mailsSent: sql<number>`(count(*) filter (where ${outreachMessages.channel} = 'email' and ${outreachMessages.step} is not null))::int`,
        contactMoments: sql<number>`count(*)::int`,
        lastContactAt: sql<Date | null>`max(${outreachMessages.sentAt})`.mapWith((v) => (v ? new Date(v) : null)),
      })
      .from(outreachMessages)
      .where(
        and(
          eq(outreachMessages.workspaceId, workspaceId),
          inArray(outreachMessages.contactId, contactIds),
          eq(outreachMessages.direction, "out"),
          eq(outreachMessages.status, "sent"),
        ),
      )
      .groupBy(outreachMessages.contactId),
  ]);

  const byContact = new Map(counts.map((c) => [c.contactId, c]));
  for (const s of sequences) {
    if (!s.contactId) continue;
    const c = byContact.get(s.contactId);
    out.set(s.contactId, {
      sequenceStatus: s.sequenceStatus,
      nextActionAt: s.nextActionAt,
      nextActionType: s.nextActionType,
      mailsSent: c?.mailsSent ?? 0,
      contactMoments: c?.contactMoments ?? 0,
      lastContactAt: c?.lastContactAt ?? null,
    });
  }
  // Leads with contact moments but no outreach row (logged by hand later).
  for (const c of counts) {
    if (!c.contactId || out.has(c.contactId)) continue;
    out.set(c.contactId, {
      sequenceStatus: "not_started",
      nextActionAt: null,
      nextActionType: null,
      mailsSent: c.mailsSent,
      contactMoments: c.contactMoments,
      lastContactAt: c.lastContactAt,
    });
  }
  return out;
}

/** The whole history with a lead, oldest first. */
export async function listMessages(
  db: Db | Tx,
  workspaceId: string,
  by: { contactId: string } | { outreachId: string },
) {
  return db
    .select({
      id: outreachMessages.id,
      direction: outreachMessages.direction,
      channel: outreachMessages.channel,
      status: outreachMessages.status,
      subject: outreachMessages.subject,
      body: outreachMessages.body,
      sentAt: outreachMessages.sentAt,
      createdAt: outreachMessages.createdAt,
      step: outreachMessages.step,
      category: outreachMessages.category,
      error: outreachMessages.error,
      fromEmail: emailMessages.fromEmail,
    })
    .from(outreachMessages)
    .leftJoin(emailMessages, eq(emailMessages.id, outreachMessages.emailMessageId))
    .where(
      and(
        eq(outreachMessages.workspaceId, workspaceId),
        "contactId" in by
          ? eq(outreachMessages.contactId, by.contactId)
          : eq(outreachMessages.outreachId, by.outreachId),
      ),
    )
    .orderBy(asc(sql`coalesce(${outreachMessages.sentAt}, ${outreachMessages.createdAt})`));
}

export type TimelineMessage = Awaited<ReturnType<typeof listMessages>>[number];
