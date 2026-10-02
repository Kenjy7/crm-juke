import "server-only";
import { and, asc, eq, gte, isNull, lt, lte, or, sql } from "drizzle-orm";
import { env } from "@/env";
import { db } from "@/lib/db";
import {
  activities,
  contacts,
  mailAccounts,
  outreach,
  outreachMessages,
  outreachSettings,
  outreachTasks,
  prospects,
} from "@/lib/db/schema";
import { sendAsUser } from "@/features/mail-accounts/send";
import { startOfBrusselsDay } from "./calendar";
import { renderDigest, shouldSendDigest, type DigestData } from "./digest-rules";
import { countSentToday, loadSendSettings } from "./queue";
import { notify } from "./notify";
import { bounceWarning } from "./stats-rules";
import { brusselsDateString, TASK_TYPE_LABELS } from "./task-rules";

// The daily digest (phase 8): every workday at 8 Brussels one mail plus
// one notification with what needs you. Nothing to tell: nothing sent.
// Runs with the service-role db (cron has no user); every query is scoped
// by workspaceId.

const timeFormatter = new Intl.DateTimeFormat("nl-BE", {
  timeZone: "Europe/Brussels",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

async function gather(workspaceId: string, now: Date): Promise<DigestData> {
  const dayStart = startOfBrusselsDay(now);
  const yesterdayStart = startOfBrusselsDay(new Date(dayStart.getTime() - 12 * 60 * 60 * 1000));
  const today = brusselsDateString(now);
  const cohortFrom = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000).toISOString();
  const yStartIso = yesterdayStart.toISOString();
  const dStartIso = dayStart.toISOString();

  const [counts] = await db
    .select({
      toApprove: sql<number>`(count(*) filter (where ${outreach.status} = 'draft_ready'))::int`,
      toReview: sql<number>`(count(*) filter (where ${outreach.status} = 'replied' and ${outreach.sequenceStatus} = 'paused'))::int`,
      queued: sql<number>`(count(*) filter (where ${outreach.status} = 'queued'))::int`,
      mailed90: sql<number>`(count(*) filter (where ${outreach.firstSentAt} >= ${cohortFrom}))::int`,
      bounced90: sql<number>`(count(*) filter (where ${outreach.firstSentAt} >= ${cohortFrom} and ${outreach.status} = 'blocked'))::int`,
    })
    .from(outreach)
    .where(eq(outreach.workspaceId, workspaceId));

  const [msgCounts] = await db
    .select({
      unmatched: sql<number>`(count(*) filter (where ${outreachMessages.category} = 'unmatched' and ${outreachMessages.outreachId} is null))::int`,
      sentYesterday: sql<number>`(count(*) filter (where ${outreachMessages.direction} = 'out' and ${outreachMessages.channel} = 'email' and ${outreachMessages.status} = 'sent' and ${outreachMessages.step} is not null and ${outreachMessages.sentAt} >= ${yStartIso} and ${outreachMessages.sentAt} < ${dStartIso}))::int`,
    })
    .from(outreachMessages)
    .where(eq(outreachMessages.workspaceId, workspaceId));

  const tasksDue = await db
    .select({ type: outreachTasks.type, dueDate: outreachTasks.dueDate, name: prospects.name, note: outreachTasks.note })
    .from(outreachTasks)
    .leftJoin(outreach, eq(outreach.id, outreachTasks.outreachId))
    .leftJoin(prospects, eq(prospects.id, outreach.prospectId))
    .where(
      and(
        eq(outreachTasks.workspaceId, workspaceId),
        eq(outreachTasks.status, "open"),
        lte(outreachTasks.dueDate, today),
      ),
    )
    .orderBy(asc(outreachTasks.dueDate))
    .limit(15);

  const answers = await db
    .select({ category: outreachMessages.category, name: prospects.name })
    .from(outreachMessages)
    .innerJoin(outreach, eq(outreach.id, outreachMessages.outreachId))
    .innerJoin(prospects, eq(prospects.id, outreach.prospectId))
    .where(
      and(
        eq(outreachMessages.workspaceId, workspaceId),
        eq(outreachMessages.direction, "in"),
        gte(outreachMessages.sentAt, yesterdayStart),
        lt(outreachMessages.sentAt, dayStart),
        or(isNull(outreachMessages.category), sql`${outreachMessages.category} not in ('afwezig', 'bounce', 'unmatched')`),
      ),
    )
    .limit(15);

  const bookings = await db
    .select({ metadata: activities.metadata, firstName: contacts.firstName, lastName: contacts.lastName })
    .from(activities)
    .innerJoin(contacts, eq(contacts.id, activities.objectId))
    .where(
      and(
        eq(activities.workspaceId, workspaceId),
        eq(activities.objectType, "contact"),
        sql`${activities.metadata}->>'booking' = 'created'`,
        gte(activities.createdAt, yesterdayStart),
        lt(activities.createdAt, dayStart),
      ),
    )
    .limit(10);

  const settings = await loadSendSettings(db, workspaceId);
  const sentToday = await countSentToday(db, workspaceId, now);

  return {
    toApprove: counts?.toApprove ?? 0,
    toReview: counts?.toReview ?? 0,
    unmatched: msgCounts?.unmatched ?? 0,
    tasksDue: tasksDue.map(
      (t) =>
        `${TASK_TYPE_LABELS[t.type]} · ${t.name ?? t.note ?? "—"}${t.dueDate < today ? " (overdue)" : ""}`,
    ),
    sentYesterday: msgCounts?.sentYesterday ?? 0,
    answersYesterday: answers.map((a) => `${a.name}: ${a.category ?? "antwoord"}`),
    bookingsYesterday: bookings.map((b) => {
      const meta = b.metadata as { starts_at?: string | null } | null;
      const when = meta?.starts_at ? timeFormatter.format(new Date(meta.starts_at)) : null;
      const who = [b.firstName, b.lastName].filter(Boolean).join(" ");
      return when ? `${who} · ${when}` : who;
    }),
    queued: counts?.queued ?? 0,
    sendsLeftToday: Math.max(settings.dailyLimit - sentToday, 0),
    bounceWarning: bounceWarning(counts?.bounced90 ?? 0, counts?.mailed90 ?? 0),
  };
}

export type DigestReport = { workspaceId: string; result: "sent" | "empty" | "not_now" | "no_mailbox" }[];

/** One digest per workspace that has outreach, at most once a day. */
export async function runDailyDigest(now = new Date()): Promise<DigestReport> {
  const report: DigestReport = [];
  const workspaces = await db.selectDistinct({ id: outreach.workspaceId }).from(outreach);

  for (const { id: workspaceId } of workspaces) {
    try {
      const [settings] = await db
        .select({ lastDigestAt: outreachSettings.lastDigestAt })
        .from(outreachSettings)
        .where(eq(outreachSettings.workspaceId, workspaceId))
        .limit(1);
      if (!shouldSendDigest(now, settings?.lastDigestAt ?? null)) {
        report.push({ workspaceId, result: "not_now" });
        continue;
      }
      // Claim the day before doing the work, so the 6:00 and 7:00 UTC
      // cron fires can never both send.
      await db.insert(outreachSettings).values({ workspaceId }).onConflictDoNothing();
      const [claimed] = await db
        .update(outreachSettings)
        .set({ lastDigestAt: now })
        .where(
          and(
            eq(outreachSettings.workspaceId, workspaceId),
            or(isNull(outreachSettings.lastDigestAt), lt(outreachSettings.lastDigestAt, startOfBrusselsDay(now))),
          ),
        )
        .returning({ workspaceId: outreachSettings.workspaceId });
      if (!claimed) {
        report.push({ workspaceId, result: "not_now" });
        continue;
      }

      const data = await gather(workspaceId, now);
      const digest = renderDigest(data, env.NEXT_PUBLIC_APP_URL.replace(/\/$/, ""), now);
      if (!digest) {
        report.push({ workspaceId, result: "empty" });
        continue;
      }

      const [account] = await db
        .select({ userId: mailAccounts.userId, email: mailAccounts.email })
        .from(mailAccounts)
        .where(eq(mailAccounts.workspaceId, workspaceId))
        .limit(1);
      if (account) {
        await sendAsUser(
          { userId: account.userId, workspaceId },
          { to: account.email, subject: digest.subject, text: digest.text },
        );
        await notify({
          workspaceId,
          userId: account.userId,
          type: "outreach_reply",
          title: digest.subject,
          body: null,
          link: "/leads/outreach",
        });
        report.push({ workspaceId, result: "sent" });
        console.info("[outreach] digest sent", { workspaceId });
      } else {
        report.push({ workspaceId, result: "no_mailbox" });
        console.warn("[outreach] digest skipped: no mailbox", { workspaceId });
      }
    } catch (e) {
      console.error("[outreach] digest failed", { workspaceId, error: e });
    }
  }
  return report;
}
