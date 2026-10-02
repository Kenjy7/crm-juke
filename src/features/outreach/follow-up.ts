import "server-only";
import { and, eq, gt, inArray, isNotNull, lte, or, sql } from "drizzle-orm";
import type { Db, Tx } from "@/lib/db";
import { completeJson } from "@/lib/ai/openai";
import { emailMessages, outreach, outreachMessages, type Outreach } from "@/lib/db/schema";
import { addWorkdays } from "./calendar";
import { recordReceivedMail } from "./messages";
import { followUpSystem, followUpUser, tidy, withFooter } from "./prompts";
import { followUpSchema, type Analysis } from "./schemas";

// Two follow-ups at most: the first 5 working days after the first mail,
// the second 7 working days later. 7 working days after that without an
// answer the outreach closes as "no reply".
export const FOLLOW_UP_WORKDAYS = [5, 7, 7] as const;
export const MAX_FOLLOW_UPS = 2;

// Cold mail from your own mailbox: stay well under what gets a domain
// flagged. Counts first mails and follow-ups alike. Changeable per
// workspace on the exclusions page (outreach_settings.daily_limit).
export const DEFAULT_DAILY_LIMIT = 10;

/** When to follow up after sending the mail of `step` (0 = first mail). */
export function nextFollowUpAfter(step: number, sentAt: Date) {
  return addWorkdays(sentAt, FOLLOW_UP_WORKDAYS[Math.min(step, FOLLOW_UP_WORKDAYS.length - 1)]!);
}

/**
 * Has anyone written back since the first mail that wasn't dealt with yet?
 * Matches on the lead and on the address we wrote to, so a reply counts
 * even before the lead exists. A reply already in this outreach's history
 * (say an out-of-office after which you resumed the sequence) doesn't count
 * again.
 */
export async function findReply(
  db: Db | Tx,
  o: {
    id: string;
    workspaceId: string;
    contactId: string | null;
    recipientEmail: string | null;
    firstSentAt: Date | null;
  },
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
        sql`not exists (select 1 from ${outreachMessages} where ${outreachMessages.emailMessageId} = ${emailMessages.id} and ${outreachMessages.outreachId} = ${o.id})`,
      ),
    )
    .orderBy(emailMessages.sentAt)
    .limit(1);
  return reply ?? null;
}

/**
 * A reply came in: the sequence pauses at once, so no follow-up goes out
 * until you (or, later, the AI) judged the answer. Approved mails still in
 * the send queue leave it; the draft text stays on the row, so resuming
 * brings it back. The reply goes into the lead's history.
 */
export async function markReplied(
  db: Db | Tx,
  o: { id: string; workspaceId: string; contactId: string | null },
  reply: { id: string; sentAt: Date },
) {
  await db
    .delete(outreachMessages)
    .where(and(eq(outreachMessages.outreachId, o.id), eq(outreachMessages.status, "approved")));
  await db
    .update(outreach)
    .set({
      status: "replied",
      sequenceStatus: "paused",
      repliedAt: reply.sentAt,
      nextActionAt: null,
      nextActionType: "review",
    })
    .where(eq(outreach.id, o.id));
  await recordReceivedMail(db, {
    workspaceId: o.workspaceId,
    contactId: o.contactId,
    outreachId: o.id,
    emailMessageId: reply.id,
  });
}

export class FollowUpFormatError extends Error {}

/** The AI's follow-up on the first mail, ready to put in the draft. */
export async function composeFollowUp(o: Pick<Outreach, "step" | "analysis" | "firstBody" | "firstSubject">) {
  const raw = await completeJson({
    system: followUpSystem(o.step),
    user: followUpUser((o.analysis ?? {}) as Analysis, o.firstBody ?? ""),
    maxTokens: 500,
    temperature: 0.3,
  });
  let parsed;
  try {
    parsed = followUpSchema.parse(JSON.parse(raw));
  } catch {
    throw new FollowUpFormatError("The AI answered in an unexpected format. Try again.");
  }
  return {
    subject: o.firstSubject ? `Re: ${o.firstSubject.replace(/^re:\s*/i, "")}` : "Opvolging",
    body: withFooter(tidy(parsed.body)),
  };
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
        inArray(outreach.status, ["sent", "draft_ready", "queued"]),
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
