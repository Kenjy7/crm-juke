import "server-only";
import { and, eq, gt, inArray, isNotNull, lte, or, sql } from "drizzle-orm";
import type { Db, Tx } from "@/lib/db";
import { emailMessages, outreach } from "@/lib/db/schema";
import { recordReceivedMail } from "./messages";

// Two follow-ups at most: the first 5 working days after the first mail,
// the second 7 working days later. 7 working days after that without an
// answer the outreach closes as "no reply".
export const FOLLOW_UP_WORKDAYS = [5, 7, 7] as const;
export const MAX_FOLLOW_UPS = 2;

// Cold mail from your own mailbox: stay well under what gets a domain
// flagged. Counts first mails and follow-ups alike.
export const DAILY_SEND_LIMIT = 20;

export function addWorkdays(from: Date, days: number) {
  const d = new Date(from);
  let left = days;
  while (left > 0) {
    d.setDate(d.getDate() + 1);
    const day = d.getDay();
    if (day !== 0 && day !== 6) left--;
  }
  return d;
}

/** When to follow up after sending the mail of `step` (0 = first mail). */
export function nextFollowUpAfter(step: number, sentAt: Date) {
  return addWorkdays(sentAt, FOLLOW_UP_WORKDAYS[Math.min(step, FOLLOW_UP_WORKDAYS.length - 1)]!);
}

/**
 * Has anyone written back since the first mail? Matches on the lead and on
 * the address we wrote to, so a reply counts even before the lead exists.
 */
export async function findReply(
  db: Db | Tx,
  o: { workspaceId: string; contactId: string | null; recipientEmail: string | null; firstSentAt: Date | null },
) {
  if (!o.firstSentAt) return null;
  const who = [
    o.contactId ? eq(emailMessages.contactId, o.contactId) : undefined,
    o.recipientEmail ? eq(sql`lower(${emailMessages.fromEmail})`, o.recipientEmail.toLowerCase()) : undefined,
  ].filter(Boolean);
  if (who.length === 0) return null;
  const [reply] = await db
    .select({ id: emailMessages.id, sentAt: emailMessages.sentAt, subject: emailMessages.subject })
    .from(emailMessages)
    .where(
      and(
        eq(emailMessages.workspaceId, o.workspaceId),
        eq(emailMessages.direction, "inbound"),
        gt(emailMessages.sentAt, o.firstSentAt),
        or(...who),
      ),
    )
    .orderBy(emailMessages.sentAt)
    .limit(1);
  return reply ?? null;
}

/**
 * Stops the sequence on a reply and puts the reply in the lead's history.
 */
export async function markReplied(
  db: Db | Tx,
  o: { id: string; workspaceId: string; contactId: string | null },
  reply: { id: string; sentAt: Date },
) {
  await db
    .update(outreach)
    .set({
      status: "replied",
      sequenceStatus: "answered",
      repliedAt: reply.sentAt,
      nextActionAt: null,
      nextActionType: null,
    })
    .where(eq(outreach.id, o.id));
  await recordReceivedMail(db, {
    workspaceId: o.workspaceId,
    contactId: o.contactId,
    outreachId: o.id,
    emailMessageId: reply.id,
  });
}

/**
 * Brings statuses up to date: a reply stops all follow-ups at once, and an
 * outreach past its last follow-up closes as "no reply". Cheap enough to
 * run whenever the outreach pages load.
 */
export async function refreshOutreach(db: Db | Tx, workspaceId: string) {
  const open = await db
    .select()
    .from(outreach)
    .where(
      and(
        eq(outreach.workspaceId, workspaceId),
        inArray(outreach.status, ["sent", "draft_ready"]),
        isNotNull(outreach.firstSentAt),
      ),
    );

  const now = new Date();
  for (const o of open) {
    const reply = await findReply(db, o);
    if (reply) {
      await markReplied(db, o, reply);
      continue;
    }
    if (o.status === "sent" && o.step > MAX_FOLLOW_UPS && o.nextActionAt && o.nextActionAt <= now) {
      await db
        .update(outreach)
        .set({ status: "no_reply", sequenceStatus: "completed", nextActionAt: null, nextActionType: null })
        .where(eq(outreach.id, o.id));
    }
  }
}

export const followUpDue = (now = new Date()) =>
  and(
    eq(outreach.status, "sent"),
    lte(outreach.step, MAX_FOLLOW_UPS),
    lte(outreach.nextActionAt, now),
  );
