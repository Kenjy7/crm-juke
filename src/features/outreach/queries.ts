import "server-only";
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, lte, or, sql, type SQL } from "drizzle-orm";
import { requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import {
  companies,
  contacts,
  emailMessages,
  outreach,
  outreachExclusions,
  outreachMessages,
  outreachTasks,
  prospects,
} from "@/lib/db/schema";
import { brusselsInstant, brusselsParts, isWorkday, nextSendTime, WINDOW_START_MINUTES } from "./calendar";
import { followUpDue, MAX_FOLLOW_UPS, refreshOutreach } from "./follow-up";
import { brusselsDateString } from "./task-rules";
import { listMessages } from "./messages";
import { countSentToday, loadSendSettings } from "./queue";
import type { Analysis, Enrichment } from "./schemas";

// Tabs of the outreach queue, in working order.
export const OUTREACH_TABS = [
  "to_send",
  "queued",
  "follow_up",
  "researched",
  "waiting",
  "replied",
  "closed",
] as const;
export type OutreachTab = (typeof OUTREACH_TABS)[number];

export const OUTREACH_TAB_LABELS: Record<OutreachTab, string> = {
  to_send: "To approve",
  queued: "In send queue",
  follow_up: "Follow-up due",
  researched: "Researched",
  waiting: "Waiting for reply",
  replied: "Replied",
  closed: "Closed",
};

function tabFilter(tab: OutreachTab, now: Date): SQL | undefined {
  switch (tab) {
    case "to_send":
      return eq(outreach.status, "draft_ready");
    case "queued":
      return eq(outreach.status, "queued");
    case "follow_up":
      return followUpDue(now);
    case "researched":
      return eq(outreach.status, "enriched");
    case "waiting":
      return and(
        eq(outreach.status, "sent"),
        or(gt(outreach.step, MAX_FOLLOW_UPS), gt(outreach.nextActionAt, now)),
      );
    case "replied":
      return eq(outreach.status, "replied");
    case "closed":
      return inArray(outreach.status, ["skipped", "no_reply", "opted_out", "blocked"]);
  }
}

export async function listOutreach(tab: OutreachTab) {
  const { userId, workspaceId } = await requireWorkspace();
  return withRLS(userId, async (tx) => {
    await refreshOutreach(tx, workspaceId);
    const now = new Date();
    return tx
      .select({
        id: outreach.id,
        prospectId: outreach.prospectId,
        status: outreach.status,
        sequenceStatus: outreach.sequenceStatus,
        score: outreach.score,
        sector: outreach.sector,
        step: outreach.step,
        subject: outreach.subject,
        firstSubject: outreach.firstSubject,
        recipientEmail: outreach.recipientEmail,
        lastSentAt: outreach.lastSentAt,
        nextActionAt: outreach.nextActionAt,
        updatedAt: outreach.updatedAt,
        hook: sql<string | null>`${outreach.analysis}->>'hook'`,
        name: prospects.name,
        city: prospects.city,
        category: prospects.category,
      })
      .from(outreach)
      .innerJoin(prospects, eq(prospects.id, outreach.prospectId))
      .where(and(eq(outreach.workspaceId, workspaceId), tabFilter(tab, now)))
      .orderBy(
        ...(tab === "follow_up"
          ? [asc(outreach.nextActionAt)]
          : tab === "queued"
            ? [asc(outreach.updatedAt)]
            : tab === "to_send" || tab === "researched"
            ? [desc(outreach.score), desc(outreach.updatedAt)]
            : [desc(outreach.updatedAt)]),
      )
      .limit(300);
  });
}

export type OutreachListItem = Awaited<ReturnType<typeof listOutreach>>[number];

export async function countOutreachByTab(): Promise<Record<OutreachTab, number>> {
  const { userId, workspaceId } = await requireWorkspace();
  const now = new Date();
  const [row] = await withRLS(userId, (tx) =>
    tx
      .select(
        Object.fromEntries(
          OUTREACH_TABS.map((tab) => [
            tab,
            sql<number>`(count(*) filter (where ${tabFilter(tab, now)}))::int`,
          ]),
        ) as Record<OutreachTab, SQL<number>>,
      )
      .from(outreach)
      .where(eq(outreach.workspaceId, workspaceId)),
  );
  return row as Record<OutreachTab, number>;
}

/** The prospect a lead came from, so the lead page can link to its outreach. */
export async function findProspectForContact(contactId: string) {
  const { userId, workspaceId } = await requireWorkspace();
  const [row] = await withRLS(userId, (tx) =>
    tx
      .select({ id: prospects.id })
      .from(prospects)
      .where(and(eq(prospects.workspaceId, workspaceId), eq(prospects.contactId, contactId)))
      .limit(1),
  );
  return row?.id ?? null;
}

/** One prospect with its outreach and the mail exchanged so far. */
export async function getOutreach(prospectId: string) {
  const { userId, workspaceId } = await requireWorkspace();
  return withRLS(userId, async (tx) => {
    await refreshOutreach(tx, workspaceId);
    const [prospect] = await tx
      .select()
      .from(prospects)
      .where(and(eq(prospects.id, prospectId), eq(prospects.workspaceId, workspaceId)))
      .limit(1);
    if (!prospect) return null;

    const [o] = await tx
      .select()
      .from(outreach)
      .where(and(eq(outreach.prospectId, prospectId), eq(outreach.workspaceId, workspaceId)))
      .limit(1);

    // The lead's whole history; before the lead exists, only this outreach.
    const contactId = o?.contactId ?? prospect.contactId;
    const messages = contactId
      ? await listMessages(tx, workspaceId, { contactId })
      : o
        ? await listMessages(tx, workspaceId, { outreachId: o.id })
        : [];

    return {
      prospect,
      outreach: o
        ? {
            ...o,
            enrichment: o.enrichment as Enrichment | null,
            analysis: o.analysis as Analysis | null,
          }
        : null,
      messages,
    };
  });
}

export type OutreachDetail = NonNullable<Awaited<ReturnType<typeof getOutreach>>>;

/** Every contact moment with a lead, oldest first, for its timeline. */
export async function listLeadMessages(contactId: string) {
  const { userId, workspaceId } = await requireWorkspace();
  return withRLS(userId, (tx) => listMessages(tx, workspaceId, { contactId }));
}

const slotFormatter = new Intl.DateTimeFormat("nl-BE", {
  timeZone: "Europe/Brussels",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** The first send slot on a workday after today (for a full daily limit). */
function firstSlotAfterToday(now: Date) {
  const p = brusselsParts(now);
  let d = { year: p.year, month: p.month, day: p.day };
  do {
    const u = new Date(Date.UTC(d.year, d.month - 1, d.day + 1));
    d = { year: u.getUTCFullYear(), month: u.getUTCMonth() + 1, day: u.getUTCDate() };
  } while (!isWorkday(d));
  return brusselsInstant(d, WINDOW_START_MINUTES);
}

/** Where the send queue stands: today's count and the next send slot. */
export async function getQueueStatus() {
  const { userId, workspaceId } = await requireWorkspace();
  return withRLS(userId, async (tx) => {
    const now = new Date();
    const [settings, sentToday] = await Promise.all([
      loadSendSettings(tx, workspaceId),
      countSentToday(tx, workspaceId, now),
    ]);
    const full = sentToday >= settings.dailyLimit;
    let next = full ? firstSlotAfterToday(now) : nextSendTime(now);
    if (!full && settings.nextSendAt && settings.nextSendAt > next) next = nextSendTime(settings.nextSendAt);
    return {
      dailyLimit: settings.dailyLimit,
      regions: settings.regions,
      bookingUrl: settings.bookingUrl,
      sentToday,
      full,
      nextSlot: next,
      note: `${sentToday}/${settings.dailyLimit} sent today${full ? " (limit reached)" : ""}. Next send slot: ${
        next <= now ? "now" : slotFormatter.format(next)
      }.`,
    };
  });
}

export type QueueStatus = Awaited<ReturnType<typeof getQueueStatus>>;

export async function listExclusions() {
  const { userId, workspaceId } = await requireWorkspace();
  return withRLS(userId, (tx) =>
    tx
      .select()
      .from(outreachExclusions)
      .where(eq(outreachExclusions.workspaceId, workspaceId))
      .orderBy(desc(outreachExclusions.createdAt)),
  );
}

/** Answers to outreach we couldn't place, newest first, for you to assign. */
export async function listUnmatched() {
  const { userId, workspaceId } = await requireWorkspace();
  return withRLS(userId, async (tx) => {
    const rows = await tx
      .select({
        id: outreachMessages.id,
        subject: outreachMessages.subject,
        body: outreachMessages.body,
        sentAt: outreachMessages.sentAt,
        fromEmail: emailMessages.fromEmail,
        fromName: emailMessages.fromName,
      })
      .from(outreachMessages)
      .leftJoin(emailMessages, eq(emailMessages.id, outreachMessages.emailMessageId))
      .where(
        and(
          eq(outreachMessages.workspaceId, workspaceId),
          eq(outreachMessages.category, "unmatched"),
          isNull(outreachMessages.outreachId),
        ),
      )
      .orderBy(desc(outreachMessages.sentAt))
      .limit(100);
    // What it can be assigned to: every outreach that mailed someone.
    const options = await tx
      .select({ prospectId: outreach.prospectId, name: prospects.name, recipientEmail: outreach.recipientEmail })
      .from(outreach)
      .innerJoin(prospects, eq(prospects.id, outreach.prospectId))
      .where(and(eq(outreach.workspaceId, workspaceId), isNotNull(outreach.firstSentAt)))
      .orderBy(desc(outreach.firstSentAt))
      .limit(300);
    return { rows, options };
  });
}

export async function countUnmatched() {
  const { userId, workspaceId } = await requireWorkspace();
  const [row] = await withRLS(userId, (tx) =>
    tx
      .select({ n: sql<number>`count(*)::int` })
      .from(outreachMessages)
      .where(
        and(
          eq(outreachMessages.workspaceId, workspaceId),
          eq(outreachMessages.category, "unmatched"),
          isNull(outreachMessages.outreachId),
        ),
      ),
  );
  return row?.n ?? 0;
}

// --- Call and LinkedIn tasks (phase 5) --------------------------------------

/** Open tasks, overdue and today first; the "today" list of the spec. */
export async function listOutreachTasks() {
  const { userId, workspaceId } = await requireWorkspace();
  return withRLS(userId, (tx) =>
    tx
      .select({
        id: outreachTasks.id,
        type: outreachTasks.type,
        dueDate: outreachTasks.dueDate,
        note: outreachTasks.note,
        createdAt: outreachTasks.createdAt,
        contactId: outreachTasks.contactId,
        prospectId: outreach.prospectId,
        name: prospects.name,
        phone: sql<string | null>`coalesce(${contacts.phone}, ${prospects.phone})`,
        linkedinUrl: companies.linkedinUrl,
      })
      .from(outreachTasks)
      .leftJoin(outreach, eq(outreach.id, outreachTasks.outreachId))
      .leftJoin(prospects, eq(prospects.id, outreach.prospectId))
      .leftJoin(contacts, eq(contacts.id, outreachTasks.contactId))
      .leftJoin(companies, eq(companies.id, contacts.companyId))
      .where(and(eq(outreachTasks.workspaceId, workspaceId), eq(outreachTasks.status, "open")))
      .orderBy(asc(outreachTasks.dueDate), asc(outreachTasks.createdAt))
      .limit(200),
  );
}

export type OutreachTaskRow = Awaited<ReturnType<typeof listOutreachTasks>>[number];

/** Open tasks that are due today or overdue. */
export async function countOutreachTasksDue() {
  const { userId, workspaceId } = await requireWorkspace();
  const today = brusselsDateString(new Date());
  const [row] = await withRLS(userId, (tx) =>
    tx
      .select({ n: sql<number>`count(*)::int` })
      .from(outreachTasks)
      .where(
        and(
          eq(outreachTasks.workspaceId, workspaceId),
          eq(outreachTasks.status, "open"),
          lte(outreachTasks.dueDate, today),
        ),
      ),
  );
  return row?.n ?? 0;
}

/** The open tasks of one prospect's outreach, for its detail page. */
export async function listTasksForOutreach(outreachId: string) {
  const { userId, workspaceId } = await requireWorkspace();
  return withRLS(userId, (tx) =>
    tx
      .select()
      .from(outreachTasks)
      .where(
        and(
          eq(outreachTasks.workspaceId, workspaceId),
          eq(outreachTasks.outreachId, outreachId),
          eq(outreachTasks.status, "open"),
        ),
      )
      .orderBy(asc(outreachTasks.dueDate)),
  );
}
