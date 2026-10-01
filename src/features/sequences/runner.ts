import "server-only";
import {
  and,
  asc,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  lte,
  sql,
} from "drizzle-orm";
import { db } from "@/lib/db";
import {
  companies,
  contacts,
  deals,
  emailMessages,
  mailAccounts,
  segments,
  sequenceEnrollments,
  sequenceSteps,
  sequences,
  workspaceMembers,
  type Sequence,
} from "@/lib/db/schema";
import { getAccessToken, sendViaGraph } from "@/features/mail-accounts/microsoft";
import {
  applyMergeFields,
  mergeVars,
  renderSequenceEmail,
} from "@/features/campaigns/render";
import { ensureUnsubscribeToken } from "@/features/marketing/unsubscribe";
import { selectSegmentMembers } from "@/features/segments/queries";
import { parseRules } from "@/features/segments/schemas";

// The nurture engine. Runs on the cron with the service-role client:
//   1. enrol new segment members into auto-enrolling sequences
//   2. stop enrolments that reached their goal (a reply, a won deal)
//   3. send the step that's due for everyone else
//
// Bounded per run so it fits in a scheduled function's budget; whatever is
// left simply goes out on the next tick.

const MAX_SENDS_PER_RUN = 20;
const PAUSE_MS = 400;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type SequenceRunResult = {
  enrolled: number;
  sent: number;
  stopped: number;
  completed: number;
  failed: number;
  errors: { sequenceId: string; message: string }[];
};

function addDays(from: Date, days: number): Date {
  const next = new Date(from);
  next.setDate(next.getDate() + days);
  return next;
}

async function stepsFor(sequenceId: string) {
  return db
    .select()
    .from(sequenceSteps)
    .where(eq(sequenceSteps.sequenceId, sequenceId))
    .orderBy(asc(sequenceSteps.position));
}

/** Pulls in everyone who now matches the sequence's segment. */
async function autoEnroll(sequence: Sequence): Promise<number> {
  if (!sequence.autoEnroll || !sequence.segmentId) return 0;

  const [segment] = await db
    .select()
    .from(segments)
    .where(eq(segments.id, sequence.segmentId))
    .limit(1);
  if (!segment) return 0;

  const steps = await stepsFor(sequence.id);
  if (steps.length === 0) return 0;

  const members = await selectSegmentMembers(
    db,
    sequence.workspaceId,
    segment.match,
    parseRules(segment.rules),
  );
  if (members.length === 0) return 0;

  const rows = members.map((m) => ({
    workspaceId: sequence.workspaceId,
    sequenceId: sequence.id,
    contactId: m.id,
    nextRunAt: addDays(new Date(), steps[0]?.waitDays ?? 0),
  }));

  let enrolled = 0;
  for (let i = 0; i < rows.length; i += 200) {
    const inserted = await db
      .insert(sequenceEnrollments)
      .values(rows.slice(i, i + 200))
      // Someone who already ran through the sequence isn't enrolled again.
      .onConflictDoNothing()
      .returning({ id: sequenceEnrollments.id });
    enrolled += inserted.length;
  }

  if (enrolled > 0) {
    await db
      .update(sequences)
      .set({ enrolledCount: sql`${sequences.enrolledCount} + ${enrolled}` })
      .where(eq(sequences.id, sequence.id));
  }

  return enrolled;
}

/**
 * Stops enrolments whose contact replied to us or whose deal came in. Both
 * are the point of the sequence — carrying on would be noise.
 */
async function applyStopConditions(sequence: Sequence): Promise<number> {
  if (!sequence.stopOnReply && !sequence.stopOnDealWon) return 0;

  const active = await db
    .select({
      id: sequenceEnrollments.id,
      contactId: sequenceEnrollments.contactId,
      startedAt: sequenceEnrollments.createdAt,
    })
    .from(sequenceEnrollments)
    .where(
      and(
        eq(sequenceEnrollments.sequenceId, sequence.id),
        eq(sequenceEnrollments.status, "active"),
      ),
    );
  if (active.length === 0) return 0;

  const contactIds = active.map((a) => a.contactId);
  const stops = new Map<string, string>();

  if (sequence.stopOnReply) {
    const replies = await db
      .select({
        contactId: emailMessages.contactId,
        sentAt: emailMessages.sentAt,
      })
      .from(emailMessages)
      .where(
        and(
          eq(emailMessages.workspaceId, sequence.workspaceId),
          eq(emailMessages.direction, "inbound"),
          isNotNull(emailMessages.contactId),
          inArray(emailMessages.contactId, contactIds),
        ),
      );

    for (const enrollment of active) {
      const replied = replies.some(
        (r) =>
          r.contactId === enrollment.contactId &&
          r.sentAt > enrollment.startedAt,
      );
      if (replied) stops.set(enrollment.id, "replied");
    }
  }

  if (sequence.stopOnDealWon) {
    const won = await db
      .select({ contactId: deals.contactId })
      .from(deals)
      .where(
        and(
          eq(deals.workspaceId, sequence.workspaceId),
          eq(deals.stage, "won"),
          isNotNull(deals.contactId),
          inArray(deals.contactId, contactIds),
        ),
      );
    const wonIds = new Set(won.map((w) => w.contactId));
    for (const enrollment of active) {
      if (wonIds.has(enrollment.contactId)) {
        stops.set(enrollment.id, "deal_won");
      }
    }
  }

  if (stops.size === 0) return 0;

  for (const [id, reason] of stops) {
    await db
      .update(sequenceEnrollments)
      .set({ status: "stopped", stopReason: reason, nextRunAt: null })
      .where(eq(sequenceEnrollments.id, id));
  }
  return stops.size;
}

/** Sends every step that's due for this sequence, up to `budget` mails. */
async function sendDueSteps(
  sequence: Sequence,
  budget: number,
  result: SequenceRunResult,
): Promise<number> {
  const steps = await stepsFor(sequence.id);
  if (steps.length === 0) return 0;

  const due = await db
    .select({
      id: sequenceEnrollments.id,
      currentStep: sequenceEnrollments.currentStep,
      contactId: contacts.id,
      firstName: contacts.firstName,
      lastName: contacts.lastName,
      email: contacts.email,
      companyId: contacts.companyId,
      companyName: companies.name,
      optOutAt: contacts.marketingOptOutAt,
      unsubscribeToken: contacts.unsubscribeToken,
    })
    .from(sequenceEnrollments)
    .innerJoin(contacts, eq(contacts.id, sequenceEnrollments.contactId))
    .leftJoin(companies, eq(companies.id, contacts.companyId))
    .where(
      and(
        eq(sequenceEnrollments.sequenceId, sequence.id),
        eq(sequenceEnrollments.status, "active"),
        isNotNull(sequenceEnrollments.nextRunAt),
        lte(sequenceEnrollments.nextRunAt, new Date()),
      ),
    )
    .orderBy(asc(sequenceEnrollments.nextRunAt))
    .limit(budget);

  if (due.length === 0) return 0;

  // Only ever send from the sender's own mailbox, and only while they are
  // still a member of this workspace. No fallback to someone else's inbox.
  const [account] = sequence.senderUserId
    ? await db
        .select(getTableColumns(mailAccounts))
        .from(mailAccounts)
        .innerJoin(
          workspaceMembers,
          and(
            eq(workspaceMembers.workspaceId, mailAccounts.workspaceId),
            eq(workspaceMembers.userId, mailAccounts.userId),
          ),
        )
        .where(
          and(
            eq(mailAccounts.workspaceId, sequence.workspaceId),
            eq(mailAccounts.userId, sequence.senderUserId),
          ),
        )
        .limit(1)
    : [];

  if (!account) {
    result.errors.push({
      sequenceId: sequence.id,
      message:
        "The sender's mailbox isn't connected (or they left the workspace) — the sender must reconnect in Settings → Email.",
    });
    return 0;
  }

  let token: string;
  try {
    token = await getAccessToken(account);
  } catch (e) {
    result.errors.push({
      sequenceId: sequence.id,
      message: e instanceof Error ? e.message : "Mailbox auth failed",
    });
    return 0;
  }

  let used = 0;

  for (const enrollment of due) {
    const step = steps[enrollment.currentStep];
    if (!step) {
      await db
        .update(sequenceEnrollments)
        .set({
          status: "completed",
          completedAt: new Date(),
          nextRunAt: null,
        })
        .where(eq(sequenceEnrollments.id, enrollment.id));
      result.completed += 1;
      continue;
    }

    if (enrollment.optOutAt || !enrollment.email) {
      await db
        .update(sequenceEnrollments)
        .set({
          status: "stopped",
          stopReason: enrollment.optOutAt ? "unsubscribed" : "no_email",
          nextRunAt: null,
        })
        .where(eq(sequenceEnrollments.id, enrollment.id));
      result.stopped += 1;
      continue;
    }

    try {
      const unsubscribeToken = await ensureUnsubscribeToken(
        enrollment.contactId,
        enrollment.unsubscribeToken,
      );

      const recipient = {
        email: enrollment.email,
        firstName: enrollment.firstName,
        lastName: enrollment.lastName,
        companyName: enrollment.companyName,
        unsubscribeToken,
      };

      const { html, text } = renderSequenceEmail({
        body: step.body,
        recipient,
        senderName: account.displayName ?? account.email,
      });

      const subject = applyMergeFields(
        step.subject,
        mergeVars({ ...recipient, recipientId: "" }),
      );

      const sent = await sendViaGraph(token, {
        to: enrollment.email,
        subject,
        text,
        html,
      });

      await db.insert(emailMessages).values({
        workspaceId: sequence.workspaceId,
        direction: "outbound",
        status: "sent",
        messageId: sent.internetMessageId,
        threadKey: sent.conversationId,
        fromEmail: account.email,
        mailAccountId: account.id,
        toEmails: [enrollment.email],
        subject,
        textBody: text,
        htmlBody: html,
        contactId: enrollment.contactId,
        companyId: enrollment.companyId,
        userId: sequence.senderUserId,
      });

      const nextIndex = enrollment.currentStep + 1;
      const nextStep = steps[nextIndex];

      await db
        .update(sequenceEnrollments)
        .set({
          currentStep: nextIndex,
          lastSentAt: new Date(),
          error: null,
          ...(nextStep
            ? { nextRunAt: addDays(new Date(), nextStep.waitDays) }
            : {
                status: "completed" as const,
                completedAt: new Date(),
                nextRunAt: null,
              }),
        })
        .where(eq(sequenceEnrollments.id, enrollment.id));

      if (!nextStep) result.completed += 1;
      result.sent += 1;
    } catch (e) {
      const message = e instanceof Error ? e.message : "Send failed";
      // Try again on the next run rather than dropping the contact; a
      // second failure in a row is visible in the enrolment's error.
      await db
        .update(sequenceEnrollments)
        .set({
          error: message.slice(0, 500),
          nextRunAt: addDays(new Date(), 1),
        })
        .where(eq(sequenceEnrollments.id, enrollment.id));
      result.failed += 1;
    }

    used += 1;
    await sleep(PAUSE_MS);
  }

  return used;
}

export async function runSequences(opts?: {
  sequenceId?: string;
}): Promise<SequenceRunResult> {
  const result: SequenceRunResult = {
    enrolled: 0,
    sent: 0,
    stopped: 0,
    completed: 0,
    failed: 0,
    errors: [],
  };

  const rows = await db
    .select()
    .from(sequences)
    .where(
      and(
        eq(sequences.enabled, true),
        opts?.sequenceId ? eq(sequences.id, opts.sequenceId) : undefined,
      ),
    );

  let budget = MAX_SENDS_PER_RUN;

  for (const sequence of rows) {
    try {
      result.enrolled += await autoEnroll(sequence);
      result.stopped += await applyStopConditions(sequence);
      if (budget > 0) {
        budget -= await sendDueSteps(sequence, budget, result);
      }
    } catch (e) {
      result.errors.push({
        sequenceId: sequence.id,
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }

  return result;
}
