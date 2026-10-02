import "server-only";
import { and, desc, eq, gte, inArray, isNull, ne, sql } from "drizzle-orm";
import { isOpenAiConfigured } from "@/lib/ai/openai";
import { db } from "@/lib/db";
import { outreach, prospects, prospectSearches, type Prospect } from "@/lib/db/schema";
import { analyzeOutreach } from "@/features/outreach/analyze";
import { enrichProspect, firstNameFromEmail, suggestRecipient } from "@/features/outreach/enrich";
import { exclusionReason } from "./filters";
import { selectReviewHistory } from "./history";
import { buildModel, scoreProspect, type ProspectModel } from "./learning";
import { DISMISS_REASON_LABELS } from "./schemas";
import { computeWarmth, sectorOf, WARM_THRESHOLD } from "./warmth";

// The warm check. Runs hourly (and from the button on the prospects page)
// with the service-role db; every write is scoped by workspaceId.
//
// 1. Dismisses new prospects the filters rule out (holdings and the like).
// 2. Researches the most promising unchecked prospects (KBO, Google,
//    their website), scores how warm they are and fills in the contact
//    details it found. Warm ones get their research saved as an outreach.
// 3. Lets the AI analyse the warmest of those, so they're ready to mail.
//
// Daily limits keep the paid APIs in check: the Google lookup in step 2
// and the OpenAI call in step 3.

export const DAILY_CHECKS = 30;
export const DAILY_AUTO_ANALYSES = 10;

// Netlify stops a function at ~26s; stay well under.
const RUN_BUDGET_MS = 20_000;
// Room one research needs: KBO + Google + a few website pages.
const CHECK_MS = 9_000;
const ANALYSIS_MS = 12_000;
const PARALLEL_CHECKS = 3;

// Midnight in Brussels, where the daily limits reset.
const startOfDay = sql`(date_trunc('day', now() at time zone 'Europe/Brussels') at time zone 'Europe/Brussels')`;

/** Step 1. Returns how many were dismissed. */
export async function dismissExcluded(workspaceId?: string) {
  const rows = await db
    .select({ id: prospects.id, name: prospects.name, category: prospects.category })
    .from(prospects)
    .where(
      and(
        eq(prospects.status, "new"),
        // Added by hand as research: you chose those yourself.
        ne(prospects.source, "research"),
        workspaceId ? eq(prospects.workspaceId, workspaceId) : undefined,
      ),
    );
  const ids = rows.filter((r) => exclusionReason(r)).map((r) => r.id);
  if (ids.length === 0) return 0;
  await db
    .update(prospects)
    .set({ status: "dismissed", dismissReason: "auto_filtered", reviewedAt: new Date() })
    .where(and(inArray(prospects.id, ids), eq(prospects.status, "new")));
  return ids.length;
}

async function checksToday() {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(prospects)
    .where(gte(prospects.qualifiedAt, startOfDay));
  return row?.n ?? 0;
}

// Counts analyses from the button too: they cost the same.
async function analysesToday() {
  const [row] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(outreach)
    .where(gte(outreach.analyzedAt, startOfDay));
  return row?.n ?? 0;
}

type Models = Map<string, { model: ProspectModel; searchNames: Map<string, string> }>;

async function loadModels(workspaceIds: string[]): Promise<Models> {
  const models: Models = new Map();
  for (const workspaceId of workspaceIds) {
    const [history, searches] = await Promise.all([
      selectReviewHistory(db, workspaceId),
      db
        .select({ id: prospectSearches.id, name: prospectSearches.name })
        .from(prospectSearches)
        .where(eq(prospectSearches.workspaceId, workspaceId)),
    ]);
    models.set(workspaceId, {
      model: buildModel(history.filter((r) => r.dismissReason !== "auto_filtered")),
      searchNames: new Map(searches.map((s) => [s.id, s.name])),
    });
  }
  return models;
}

function learnedFit(models: Models, p: Prospect) {
  const m = models.get(p.workspaceId);
  return m ? scoreProspect(m.model, p, m.searchNames, DISMISS_REASON_LABELS) : null;
}

/**
 * The unchecked prospects most worth a paid lookup: a known sector, a way
 * to reach them already, and what you liked before.
 */
async function pickCandidates(limit: number, models: Models, workspaceId?: string) {
  const rows = await db
    .select()
    .from(prospects)
    .where(
      and(
        eq(prospects.status, "new"),
        isNull(prospects.qualifiedAt),
        workspaceId ? eq(prospects.workspaceId, workspaceId) : undefined,
      ),
    )
    .orderBy(desc(prospects.createdAt))
    .limit(500);
  const ranked = rows.map((p) => {
    const fit = learnedFit(models, p);
    const sector = sectorOf(p.category);
    const pre =
      (fit?.score ?? 50) +
      (sector && sector !== "andere" ? 15 : 0) +
      (p.email ? 15 : 0) +
      (p.phone ? 10 : 0) +
      (p.website ? 5 : 0);
    return { p, pre };
  });
  return ranked.sort((a, b) => b.pre - a.pre).slice(0, limit).map((r) => r.p);
}

/** Step 2 for one prospect. Returns its warmth, or null when it failed. */
async function checkOne(p: Prospect, models: Models) {
  const now = new Date();
  try {
    const enrichment = await enrichProspect(p);
    const recipientEmail = suggestRecipient(p, enrichment);

    // What research found fills the gaps, so a KBO prospect without
    // contact details becomes one you can reach.
    const website =
      p.website ??
      (enrichment.website?.ok ? enrichment.website.url : null) ??
      enrichment.google?.website ??
      null;
    const phone = p.phone ?? enrichment.kbo?.phone ?? enrichment.google?.phone ?? null;
    const email = p.email ?? recipientEmail;

    const warmth = computeWarmth({
      prospect: p,
      enrichment,
      recipientEmail,
      // Judged as it is now, not as the search found it: otherwise every
      // prospect that only became reachable through research looks like
      // the unreachable ones you skipped.
      fit: learnedFit(models, { ...p, website, phone, email }),
    });

    await db
      .update(prospects)
      .set({
        warmth: warmth.score,
        warmthReasons: warmth.reasons,
        qualifiedAt: now,
        website,
        phone,
        email,
        ...(warmth.closed
          ? { status: "dismissed" as const, dismissReason: "closed", reviewedAt: now }
          : {}),
      })
      .where(and(eq(prospects.id, p.id), eq(prospects.status, "new")));

    if (!warmth.closed && warmth.score >= WARM_THRESHOLD) {
      // Keep the research, so opening the outreach doesn't pay for it twice.
      await db
        .insert(outreach)
        .values({
          workspaceId: p.workspaceId,
          prospectId: p.id,
          contactId: p.contactId,
          status: "enriched",
          enrichment,
          enrichedAt: now,
          recipientEmail,
          contactName: firstNameFromEmail(recipientEmail),
        })
        .onConflictDoNothing({ target: outreach.prospectId });
    }
    console.info("[warm-check]", { prospectId: p.id, name: p.name, warmth: warmth.score });
    return warmth.score;
  } catch (e) {
    console.error("[warm-check] failed", { prospectId: p.id, error: e });
    // Marked as checked anyway, so one broken site doesn't come back every hour.
    await db
      .update(prospects)
      .set({
        qualifiedAt: now,
        warmthReasons: [{ positive: false, text: "Research failed; open it to retry" }],
      })
      .where(eq(prospects.id, p.id));
    return null;
  }
}

/** Step 3: the warmest researched prospect without an analysis yet. */
async function nextToAnalyse(workspaceId?: string) {
  const [row] = await db
    .select({ prospect: prospects, outreach })
    .from(outreach)
    .innerJoin(prospects, eq(prospects.id, outreach.prospectId))
    .where(
      and(
        eq(outreach.status, "enriched"),
        isNull(outreach.analyzedAt),
        eq(prospects.status, "new"),
        gte(prospects.warmth, WARM_THRESHOLD),
        workspaceId ? eq(outreach.workspaceId, workspaceId) : undefined,
      ),
    )
    .orderBy(desc(prospects.warmth))
    .limit(1);
  return row ?? null;
}

export type QualifyReport = {
  dismissed: number;
  checked: number;
  warm: number;
  analysed: number;
  checksLeftToday: number;
};

export async function runWarmCheck(opts: { workspaceId?: string; budgetMs?: number } = {}): Promise<QualifyReport> {
  const deadline = Date.now() + (opts.budgetMs ?? RUN_BUDGET_MS);
  const report: QualifyReport = { dismissed: 0, checked: 0, warm: 0, analysed: 0, checksLeftToday: 0 };

  report.dismissed = await dismissExcluded(opts.workspaceId);

  let checksLeft = DAILY_CHECKS - (await checksToday());
  if (checksLeft > 0) {
    const workspaceIds = opts.workspaceId
      ? [opts.workspaceId]
      : (
          await db
            .selectDistinct({ id: prospects.workspaceId })
            .from(prospects)
            .where(and(eq(prospects.status, "new"), isNull(prospects.qualifiedAt)))
        ).map((r) => r.id);
    const models = await loadModels(workspaceIds);
    const queue = await pickCandidates(checksLeft, models, opts.workspaceId);

    while (queue.length > 0 && Date.now() + CHECK_MS < deadline && checksLeft > 0) {
      const batch = queue.splice(0, Math.min(PARALLEL_CHECKS, checksLeft));
      const scores = await Promise.all(batch.map((p) => checkOne(p, models)));
      checksLeft -= batch.length;
      report.checked += batch.length;
      report.warm += scores.filter((s) => s !== null && s >= WARM_THRESHOLD).length;
    }
  }
  report.checksLeftToday = Math.max(0, checksLeft);

  let analysesLeft = isOpenAiConfigured() ? DAILY_AUTO_ANALYSES - (await analysesToday()) : 0;
  while (analysesLeft > 0 && Date.now() + ANALYSIS_MS < deadline) {
    const next = await nextToAnalyse(opts.workspaceId);
    if (!next) break;
    try {
      await analyzeOutreach(db, next.prospect, next.outreach);
      report.analysed++;
    } catch (e) {
      console.error("[warm-check] analysis failed", { prospectId: next.prospect.id, error: e });
      break;
    }
    analysesLeft--;
  }

  return report;
}
