import "server-only";
import { and, asc, desc, eq, gt, inArray, or, sql, type SQL } from "drizzle-orm";
import { requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { outreach, prospects } from "@/lib/db/schema";
import { followUpDue, MAX_FOLLOW_UPS, refreshOutreach } from "./follow-up";
import { listMessages } from "./messages";
import type { Analysis, Enrichment } from "./schemas";

// Tabs of the outreach queue, in working order.
export const OUTREACH_TABS = [
  "to_send",
  "follow_up",
  "researched",
  "waiting",
  "replied",
  "closed",
] as const;
export type OutreachTab = (typeof OUTREACH_TABS)[number];

export const OUTREACH_TAB_LABELS: Record<OutreachTab, string> = {
  to_send: "To approve",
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
      return inArray(outreach.status, ["skipped", "no_reply", "opted_out"]);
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
