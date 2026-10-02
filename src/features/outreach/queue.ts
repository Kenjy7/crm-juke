import "server-only";
import { and, asc, eq, gte, inArray, isNotNull, isNull, lte, ne, or, sql } from "drizzle-orm";
import { env } from "@/env";
import { logActivity } from "@/lib/activity";
import { isOpenAiConfigured } from "@/lib/ai/openai";
import { db, type Db, type Tx } from "@/lib/db";
import {
  companies,
  contacts,
  deals,
  emailMessages,
  outreach,
  outreachExclusions,
  outreachMessages,
  outreachSettings,
  outreachTasks,
  prospects,
} from "@/lib/db/schema";
import { sendAsUser } from "@/features/mail-accounts/send";
import { ensureUnsubscribeToken } from "@/features/marketing/unsubscribe";
import { isSendTime, startOfBrusselsDay } from "./calendar";
import {
  composeFollowUp,
  DEFAULT_DAILY_LIMIT,
  findReply,
  followUpDue,
  markReplied,
  MAX_FOLLOW_UPS,
  nextFollowUpAfter,
  refreshOutreach,
} from "./follow-up";
import { OPT_OUT_LINE, SIGNATURE } from "./prompts";
import { callTaskDueDate, taskTypeAfterSecondMail } from "./task-rules";
import {
  decideSend,
  DEFAULT_REGIONS,
  isExcluded,
  isGenericAddress,
  PROVINCES,
  provinceOf,
  SEND_CHECK_LABELS,
  sendPauseMs,
  withUnsubscribeLink,
  type Province,
  type SendCheck,
  type SendDecision,
} from "./send-rules";

export async function loadSendSettings(d: Db | Tx, workspaceId: string) {
  const [row] = await d
    .select({
      dailyLimit: outreachSettings.dailyLimit,
      regions: outreachSettings.regions,
      bookingUrl: outreachSettings.bookingUrl,
      nextSendAt: outreachSettings.nextSendAt,
    })
    .from(outreachSettings)
    .where(eq(outreachSettings.workspaceId, workspaceId))
    .limit(1);
  if (!row) return { dailyLimit: DEFAULT_DAILY_LIMIT, regions: DEFAULT_REGIONS, bookingUrl: null, nextSendAt: null };
  return { ...row, regions: row.regions.filter((r): r is Province => (PROVINCES as readonly string[]).includes(r)) };
}

/** Sequence mails that went out since midnight Brussels time. */
export async function countSentToday(d: Db | Tx, workspaceId: string, now = new Date()) {
  const [row] = await d
    .select({ n: sql<number>`count(*)::int` })
    .from(outreachMessages)
    .where(
      and(
        eq(outreachMessages.workspaceId, workspaceId),
        eq(outreachMessages.direction, "out"),
        eq(outreachMessages.channel, "email"),
        eq(outreachMessages.status, "sent"),
        isNotNull(outreachMessages.step),
        gte(outreachMessages.sentAt, startOfBrusselsDay(now)),
      ),
    );
  return row?.n ?? 0;
}

type QueuedOutreach = {
  id: string;
  workspaceId: string;
  contactId: string | null;
  recipientEmail: string;
  sequenceStatus: string;
  firstSentAt: Date | null;
};

/** Everything the six checks need, read fresh from the database. */
export async function decideFor(
  d: Db | Tx,
  o: QueuedOutreach,
  now = new Date(),
  kind: "sequence" | "reply" = "sequence",
): Promise<SendDecision> {
  const to = o.recipientEmail.toLowerCase();

  const [lead] = o.contactId
    ? await d
        .select({
          optOutAt: contacts.marketingOptOutAt,
          leadStatus: contacts.leadStatus,
          companyId: contacts.companyId,
        })
        .from(contacts)
        .where(eq(contacts.id, o.contactId))
        .limit(1)
    : [];

  const [[optedOutByAddress], exclusions, [wonDeal], reply, sentToday, settings, [other], [place]] = await Promise.all([
    // An opt-out on any lead with this address counts, not only this one.
    d
      .select({ id: contacts.id })
      .from(contacts)
      .where(
        and(
          eq(contacts.workspaceId, o.workspaceId),
          eq(sql`lower(${contacts.email})`, to),
          isNotNull(contacts.marketingOptOutAt),
        ),
      )
      .limit(1),
    d
      .select({ value: outreachExclusions.value, reason: outreachExclusions.reason })
      .from(outreachExclusions)
      .where(eq(outreachExclusions.workspaceId, o.workspaceId)),
    o.contactId
      ? d
          .select({ id: deals.id })
          .from(deals)
          .where(
            and(
              eq(deals.workspaceId, o.workspaceId),
              eq(deals.stage, "won"),
              lead?.companyId
                ? or(eq(deals.contactId, o.contactId), eq(deals.companyId, lead.companyId))
                : eq(deals.contactId, o.contactId),
            ),
          )
          .limit(1)
      : Promise.resolve([]),
    findReply(d, o),
    countSentToday(d, o.workspaceId, now),
    loadSendSettings(d, o.workspaceId),
    d
      .select({ id: outreach.id })
      .from(outreach)
      .where(
        and(
          eq(outreach.workspaceId, o.workspaceId),
          eq(sql`lower(${outreach.recipientEmail})`, to),
          ne(outreach.id, o.id),
          or(isNotNull(outreach.firstSentAt), eq(outreach.status, "queued"), eq(outreach.sequenceStatus, "active")),
        ),
      )
      .limit(1),
    // For the lead filters: where the business is, how big it is, and any
    // consent recorded on this outreach.
    d
      .select({
        postalCode: prospects.postalCode,
        country: prospects.country,
        employees: companies.employees,
        consentEmail: outreach.consentEmail,
      })
      .from(outreach)
      .innerJoin(prospects, eq(prospects.id, outreach.prospectId))
      .leftJoin(companies, eq(companies.id, sql`coalesce(${prospects.companyId}, ${lead?.companyId ?? null}::uuid)`))
      .where(eq(outreach.id, o.id))
      .limit(1),
  ]);

  const bounces = exclusions.filter((e) => e.reason === "bounce").map((e) => e.value);
  const manual = exclusions.filter((e) => e.reason !== "bounce").map((e) => e.value);

  return decideSend({
    kind,
    optedOut: Boolean(lead?.optOutAt) || Boolean(optedOutByAddress),
    bounced: isExcluded(to, bounces),
    isCustomer: lead?.leadStatus === "customer" || Boolean(wonDeal),
    excluded: isExcluded(to, manual),
    sequenceStatus: o.sequenceStatus,
    repliedSinceLastMail: reply !== null,
    sentToday,
    dailyLimit: settings.dailyLimit,
    inOtherSequence: Boolean(other),
    personalAddress: !isGenericAddress(to),
    consent: place?.consentEmail?.toLowerCase() === to,
    province: place ? provinceOf(place.postalCode, place.country) : null,
    regions: settings.regions,
    employees: place?.employees ?? null,
  });
}

/**
 * Takes a mail out of the queue for good: the reason goes on the message
 * row (the timeline shows it) and the sequence stops.
 */
async function block(
  d: Db,
  o: QueuedOutreach & { status: string },
  messageId: string,
  check: SendCheck,
) {
  await d
    .update(outreachMessages)
    .set({ status: "failed", error: SEND_CHECK_LABELS[check] })
    .where(eq(outreachMessages.id, messageId));

  if (check === "replied") {
    const reply = await findReply(d, o);
    if (reply) await markReplied(d, o, reply);
  } else if (check === "opted_out") {
    await d
      .update(outreach)
      .set({ status: "opted_out", sequenceStatus: "stopped", optedOutAt: new Date(), nextActionAt: null, nextActionType: null })
      .where(eq(outreach.id, o.id));
  } else if (o.status === "queued") {
    await d
      .update(outreach)
      .set({ status: "blocked", sequenceStatus: "stopped", nextActionAt: null, nextActionType: null })
      .where(eq(outreach.id, o.id));
  }
  console.info("[outreach] blocked", { outreachId: o.id, check });
}

type SendResult =
  | { result: "sent"; outreachId: string }
  | { result: "blocked"; outreachId: string; check: SendCheck }
  | { result: "failed"; outreachId: string; error: string }
  | { result: "waiting"; reason: string }
  | { result: "idle" };

/**
 * Sends at most one queued mail for the workspace, oldest approval first.
 * Mails a check blocks don't count: the next one in line gets its turn.
 */
export async function sendNextQueued(workspaceId: string, now = new Date()): Promise<SendResult> {
  if (!isSendTime(now)) return { result: "waiting", reason: "outside the send window" };

  // Claim the slot so overlapping runs never send two mails at once. A
  // crash leaves the claim; it lapses after 15 minutes.
  await db.insert(outreachSettings).values({ workspaceId }).onConflictDoNothing();
  const [claimed] = await db
    .update(outreachSettings)
    .set({ nextSendAt: new Date(now.getTime() + 15 * 60_000) })
    .where(
      and(
        eq(outreachSettings.workspaceId, workspaceId),
        or(isNull(outreachSettings.nextSendAt), lte(outreachSettings.nextSendAt, now)),
      ),
    )
    .returning({ workspaceId: outreachSettings.workspaceId });
  if (!claimed) return { result: "waiting", reason: "spacing between sends" };
  const release = (at: Date | null) =>
    db.update(outreachSettings).set({ nextSendAt: at }).where(eq(outreachSettings.workspaceId, workspaceId));

  const queue = await db
    .select({
      messageId: outreachMessages.id,
      subject: outreachMessages.subject,
      body: outreachMessages.body,
      step: outreachMessages.step,
      approvedBy: outreachMessages.userId,
      o: outreach,
    })
    .from(outreachMessages)
    .innerJoin(outreach, eq(outreach.id, outreachMessages.outreachId))
    .where(
      and(
        eq(outreachMessages.workspaceId, workspaceId),
        eq(outreachMessages.status, "approved"),
        eq(outreachMessages.direction, "out"),
      ),
    )
    .orderBy(asc(outreachMessages.createdAt))
    .limit(10);

  for (const q of queue) {
    const o = q.o;
    const to = o.recipientEmail?.toLowerCase();
    if (!to || !q.subject || !q.body || !q.approvedBy || !o.contactId) {
      await db
        .update(outreachMessages)
        .set({ status: "failed", error: "Missing address, text or approver." })
        .where(eq(outreachMessages.id, q.messageId));
      continue;
    }
    const target = { ...o, recipientEmail: to };
    // A row without a step answers someone who wrote back: not cold mail.
    const isReply = q.step === null;
    const decision = await decideFor(db, target, now, isReply ? "reply" : "sequence");
    if (decision.action === "wait") {
      await release(null);
      return { result: "waiting", reason: SEND_CHECK_LABELS[decision.check] };
    }
    if (decision.action === "block") {
      await block(db, target, q.messageId, decision.check);
      continue;
    }

    // Mark it as going out first: if the database write after the send
    // fails, the mail is never sent a second time.
    const [mine] = await db
      .update(outreachMessages)
      .set({ status: "sending" })
      .where(and(eq(outreachMessages.id, q.messageId), eq(outreachMessages.status, "approved")))
      .returning({ id: outreachMessages.id });
    if (!mine) continue;

    const result = await sendOne(target, {
      messageId: q.messageId,
      subject: q.subject,
      body: q.body,
      step: q.step,
      approvedBy: q.approvedBy,
      contactId: o.contactId,
    }, now);
    await release(result.result === "sent" ? new Date(now.getTime() + sendPauseMs()) : null);
    return result;
  }

  await release(null);
  return { result: "idle" };
}

async function sendOne(
  o: typeof outreach.$inferSelect & { recipientEmail: string },
  m: { messageId: string; subject: string; body: string; step: number | null; approvedBy: string; contactId: string },
  now: Date,
): Promise<SendResult> {
  const [lead] = await db
    .select({
      token: contacts.unsubscribeToken,
      companyId: contacts.companyId,
      leadStatus: contacts.leadStatus,
      phone: contacts.phone,
    })
    .from(contacts)
    .where(eq(contacts.id, m.contactId))
    .limit(1);
  // A reply to someone who wrote back keeps its text as-is; only cold
  // sequence mail carries the unsubscribe line.
  const text =
    m.step === null
      ? m.body
      : withUnsubscribeLink(
          m.body,
          `${env.NEXT_PUBLIC_APP_URL}/u/${await ensureUnsubscribeToken(m.contactId, lead?.token ?? null)}?l=nl`,
          OPT_OUT_LINE,
          SIGNATURE.split("\n")[0]!,
        );

  let sent;
  try {
    sent = await sendAsUser({ userId: m.approvedBy, workspaceId: o.workspaceId }, { to: o.recipientEmail, subject: m.subject, text });
  } catch (e) {
    const error = e instanceof Error ? e.message : "Send failed";
    console.error("[outreach] send failed", { outreachId: o.id, error: e });
    // Back to a draft, so it shows up for approval again with the error.
    await db
      .update(outreachMessages)
      .set({ status: "failed", error: `Send failed: ${error}` })
      .where(eq(outreachMessages.id, m.messageId));
    await db
      .update(outreach)
      .set({ status: "draft_ready", subject: m.subject, body: m.body })
      .where(and(eq(outreach.id, o.id), eq(outreach.status, "queued")));
    return { result: "failed", outreachId: o.id, error };
  }

  const [mail] = await db
    .insert(emailMessages)
    .values({
      workspaceId: o.workspaceId,
      direction: "outbound",
      status: "sent",
      messageId: sent.messageId,
      fromEmail: sent.fromEmail,
      mailAccountId: sent.mailAccountId,
      toEmails: [o.recipientEmail],
      subject: m.subject,
      textBody: text,
      contactId: m.contactId,
      companyId: lead?.companyId ?? null,
      userId: m.approvedBy,
      threadKey: sent.threadKey ?? null,
    })
    .returning({ id: emailMessages.id });

  await db
    .update(outreachMessages)
    .set({
      status: "sent",
      body: text,
      messageId: sent.messageId ?? null,
      emailMessageId: mail!.id,
      sentAt: now,
      error: null,
    })
    .where(eq(outreachMessages.id, m.messageId));

  if (m.step === null) {
    // The sequence was already answered; the reply changes nothing there.
    await db
      .update(outreach)
      .set({ status: "replied", subject: null, body: null })
      .where(and(eq(outreach.id, o.id), eq(outreach.status, "queued")));
    await logActivity(db, {
      workspaceId: o.workspaceId,
      actorId: m.approvedBy,
      verb: "updated",
      objectType: "contact",
      objectId: m.contactId,
      metadata: { email_subject: m.subject, email_to: o.recipientEmail, outreach: "reply" },
    });
    console.info("[outreach] reply sent", { outreachId: o.id, to: o.recipientEmail });
    return { result: "sent", outreachId: o.id };
  }

  const first = !o.firstSentAt;
  const step = m.step - 1; // outreach.step before this mail
  await db
    .update(outreach)
    .set({
      status: "sent",
      step: m.step,
      lastSentAt: now,
      sequenceStatus: "active",
      // After the last follow-up the date stays, so the sequence closes as
      // "no reply" then, but there's nothing left to do.
      nextActionAt: nextFollowUpAfter(step, now),
      nextActionType: step < MAX_FOLLOW_UPS ? "follow_up" : null,
      subject: null,
      body: null,
      ...(first ? { firstSubject: m.subject, firstBody: m.body, firstSentAt: now } : {}),
    })
    .where(eq(outreach.id, o.id));

  // After the second mail with no reply so far, mail alone has had its
  // chance: a call task 2 workdays on (LinkedIn when there's no number).
  // At most one per outreach, however the sequence is rerun.
  if (m.step === 2) {
    const [existing] = await db
      .select({ id: outreachTasks.id })
      .from(outreachTasks)
      .where(and(eq(outreachTasks.outreachId, o.id), inArray(outreachTasks.type, ["call", "linkedin"])))
      .limit(1);
    if (!existing) {
      await db.insert(outreachTasks).values({
        workspaceId: o.workspaceId,
        contactId: m.contactId,
        outreachId: o.id,
        type: taskTypeAfterSecondMail(Boolean(lead?.phone)),
        dueDate: callTaskDueDate(now),
        assigneeId: m.approvedBy,
      });
    }
  }

  if (lead?.leadStatus === "new") {
    await db
      .update(contacts)
      .set({ leadStatus: "contacted", leadStatusChangedAt: now })
      .where(eq(contacts.id, m.contactId));
  }
  await logActivity(db, {
    workspaceId: o.workspaceId,
    actorId: m.approvedBy,
    verb: "updated",
    objectType: "contact",
    objectId: m.contactId,
    metadata: {
      email_subject: m.subject,
      email_to: o.recipientEmail,
      outreach: first ? "first_mail" : `follow_up_${step}`,
    },
  });
  console.info("[outreach] sent", { outreachId: o.id, to: o.recipientEmail, step: m.step });
  return { result: "sent", outreachId: o.id };
}

/**
 * Writes the follow-ups that came due as drafts. They wait for approval
 * like any other mail: nothing here sends.
 */
export async function draftDueFollowUps(workspaceId: string, max: number, now = new Date()) {
  if (!isOpenAiConfigured() || max <= 0) return 0;
  const due = await db
    .select()
    .from(outreach)
    .where(and(eq(outreach.workspaceId, workspaceId), eq(outreach.sequenceStatus, "active"), followUpDue(now)))
    .orderBy(asc(outreach.nextActionAt))
    .limit(max);

  let drafted = 0;
  for (const o of due) {
    if (!o.firstBody) continue;
    if (await findReply(db, o)) continue; // refreshOutreach handles it
    try {
      const draft = await composeFollowUp(o);
      const [row] = await db
        .update(outreach)
        .set({ status: "draft_ready", subject: draft.subject, body: draft.body })
        .where(and(eq(outreach.id, o.id), eq(outreach.status, "sent")))
        .returning({ id: outreach.id });
      if (row) drafted++;
    } catch (e) {
      console.error("[outreach] follow-up draft failed", { outreachId: o.id, error: e });
    }
  }
  return drafted;
}

export type SendJobReport = {
  workspaces: number;
  drafted: number;
  results: Array<{ workspaceId: string } & SendResult>;
};

/**
 * The periodic job: close replied and finished sequences, draft the
 * follow-ups that came due, and send one approved mail per workspace when
 * the send window is open.
 */
export async function runSendJob(now = new Date()): Promise<SendJobReport> {
  const workspaces = await db
    .selectDistinct({ id: outreach.workspaceId })
    .from(outreach)
    .where(inArray(outreach.status, ["sent", "draft_ready", "queued"]));

  const report: SendJobReport = { workspaces: workspaces.length, drafted: 0, results: [] };
  for (const { id } of workspaces) {
    try {
      await refreshOutreach(db, id);
      report.drafted += await draftDueFollowUps(id, 5, now);
      report.results.push({ workspaceId: id, ...(await sendNextQueued(id, now)) });
    } catch (e) {
      console.error("[outreach] send job failed", { workspaceId: id, error: e });
    }
  }
  return report;
}
