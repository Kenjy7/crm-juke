import "server-only";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { prospects, prospectSearches } from "@/lib/db/schema";
import {
  buildModel,
  scoreProspect,
  suggestImprovements,
  type Fit,
} from "./learning";
import { selectReviewHistory } from "./history";
import { WARM_THRESHOLD } from "./warmth";
import { DISMISS_REASON_LABELS, type ProspectStatus } from "./schemas";

export async function listProspectSearches() {
  const { userId, workspaceId } = await requireWorkspace();
  return withRLS(userId, (tx) =>
    tx
      .select()
      .from(prospectSearches)
      .where(eq(prospectSearches.workspaceId, workspaceId))
      .orderBy(prospectSearches.createdAt),
  );
}

export async function listProspects(opts: {
  status: ProspectStatus;
  searchId?: string;
  /** Only prospects the warm check found warm. */
  warmOnly?: boolean;
}) {
  const { userId, workspaceId } = await requireWorkspace();
  return withRLS(userId, (tx) => {
    const filters = [
      eq(prospects.workspaceId, workspaceId),
      eq(prospects.status, opts.status),
    ];
    if (opts.searchId) filters.push(eq(prospects.searchId, opts.searchId));
    if (opts.warmOnly) filters.push(gte(prospects.warmth, WARM_THRESHOLD));
    return tx
      .select({
        prospect: prospects,
        searchName: prospectSearches.name,
      })
      .from(prospects)
      .leftJoin(prospectSearches, eq(prospectSearches.id, prospects.searchId))
      .where(and(...filters))
      // Warmest first; unchecked ones after, newest first. The limit keeps
      // the checked ones in view however many unchecked pile up.
      .orderBy(sql`${prospects.warmth} desc nulls last`, desc(prospects.createdAt))
      .limit(500);
  });
}

export type ProspectListItem = Awaited<ReturnType<typeof listProspects>>[number];

export async function countProspectsByStatus(): Promise<Record<string, number>> {
  const { userId, workspaceId } = await requireWorkspace();
  const rows = await withRLS(userId, (tx) =>
    tx
      .select({ status: prospects.status, count: sql<number>`count(*)::int` })
      .from(prospects)
      .where(eq(prospects.workspaceId, workspaceId))
      .groupBy(prospects.status),
  );
  const [warm] = await withRLS(userId, (tx) =>
    tx
      .select({ count: sql<number>`count(*)::int` })
      .from(prospects)
      .where(
        and(
          eq(prospects.workspaceId, workspaceId),
          eq(prospects.status, "new"),
          gte(prospects.warmth, WARM_THRESHOLD),
        ),
      ),
  );
  return { ...Object.fromEntries(rows.map((r) => [r.status, r.count])), warm: warm?.count ?? 0 };
}

async function loadReviewHistory() {
  const { userId, workspaceId } = await requireWorkspace();
  return withRLS(userId, (tx) => selectReviewHistory(tx, workspaceId));
}

/**
 * What the finder learned from your reviews: a fit score per prospect to
 * review, and advice on the saved searches.
 */
export async function getProspectLearning(
  toScore: ProspectListItem[],
  searches: Awaited<ReturnType<typeof listProspectSearches>>,
) {
  // What the finder filtered out itself isn't your judgement; leave it out
  // of the counts and the advice as well as the model.
  const history = (await loadReviewHistory()).filter((r) => r.dismissReason !== "auto_filtered");
  const model = buildModel(history);
  const searchNames = new Map(searches.map((s) => [s.id, s.name]));

  const fits = new Map<string, Fit>();
  for (const { prospect } of toScore) {
    const fit = scoreProspect(model, prospect, searchNames, DISMISS_REASON_LABELS);
    if (fit) fits.set(prospect.id, fit);
  }

  const reasonCounts: Partial<Record<keyof typeof DISMISS_REASON_LABELS, number>> = {};
  for (const r of history) {
    if (r.status !== "dismissed" || !r.dismissReason) continue;
    const k = r.dismissReason as keyof typeof DISMISS_REASON_LABELS;
    reasonCounts[k] = (reasonCounts[k] ?? 0) + 1;
  }

  return {
    ready: model.ready,
    reviewed: history.length,
    fits,
    reasonCounts,
    ...suggestImprovements(history, searches),
  };
}

export type ProspectLearning = Awaited<ReturnType<typeof getProspectLearning>>;
