import "server-only";
import { and, asc, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { requireWorkspace } from "@/lib/auth";
import { withRLS, type Tx } from "@/lib/db";
import { deals, outreach, outreachMessages, pipelines, pipelineStages } from "@/lib/db/schema";
import { FUNNEL_PIPELINE } from "./funnel";
import { periodStart, ratio, weekKeysBetween, type Period, type Ratio } from "./stats-rules";

// The numbers behind the outreach (phase 7), computed live. The cohort is
// every outreach whose FIRST mail went out in the period; the weekly bars
// count messages by their own date. No opens anywhere: there is no
// tracking pixel.

// Answers that aren't answers: out-of-office, delivery failures, and mail
// we never managed to place.
const NON_ANSWER = sql.raw("('afwezig', 'bounce', 'unmatched')");
// What counts as a positive reaction, written or on the phone.
const POSITIVE = sql.raw("('interesse', 'vraag', 'interested')");

type CohortRow = {
  id: string;
  contactId: string | null;
  sector: string | null;
  painPoint: string | null;
  step: number;
  status: string;
  sequenceStatus: string;
  answeredMsg: boolean;
  positive: boolean;
  bouncedMsg: boolean;
};

async function loadCohort(tx: Tx, workspaceId: string, from: Date | null): Promise<CohortRow[]> {
  return tx
    .select({
      id: outreach.id,
      contactId: outreach.contactId,
      sector: outreach.sector,
      painPoint: sql<string | null>`${outreach.analysis}->'painPoints'->0->>'signal'`,
      step: outreach.step,
      status: outreach.status,
      sequenceStatus: outreach.sequenceStatus,
      answeredMsg: sql<boolean>`coalesce(bool_or(${outreachMessages.direction} = 'in' and coalesce(${outreachMessages.category}, '') not in ${NON_ANSWER}), false)`,
      positive: sql<boolean>`coalesce(bool_or(coalesce(${outreachMessages.category}, '') in ${POSITIVE}), false)`,
      bouncedMsg: sql<boolean>`coalesce(bool_or(${outreachMessages.direction} = 'in' and ${outreachMessages.category} = 'bounce'), false)`,
    })
    .from(outreach)
    .leftJoin(outreachMessages, eq(outreachMessages.outreachId, outreach.id))
    .where(
      and(
        eq(outreach.workspaceId, workspaceId),
        isNotNull(outreach.firstSentAt),
        from ? gte(outreach.firstSentAt, from) : undefined,
      ),
    )
    .groupBy(outreach.id);
}

const answered = (r: CohortRow) => r.answeredMsg || r.sequenceStatus === "answered";
const bounced = (r: CohortRow) => r.bouncedMsg || r.status === "blocked";

export type SplitRow = { key: string; answered: Ratio; positive: Ratio };

/** Answer and positive ratios per group, biggest groups first. */
function split(rows: CohortRow[], keyOf: (r: CohortRow) => string | null): SplitRow[] {
  const groups = new Map<string, CohortRow[]>();
  for (const r of rows) {
    const key = keyOf(r)?.trim();
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }
  return [...groups.entries()]
    .map(([key, g]) => ({
      key,
      answered: ratio(g.filter(answered).length, g.length),
      positive: ratio(g.filter((r) => r.positive).length, g.length),
    }))
    .sort((a, b) => b.answered.denominator - a.answered.denominator);
}

export type WeekRow = { week: string; firstMails: number; followUps: number; answers: number };

async function weeklySeries(tx: Tx, workspaceId: string, from: Date | null): Promise<WeekRow[]> {
  const rows = await tx
    .select({
      week: sql<string>`to_char(date_trunc('week', ${outreachMessages.sentAt} at time zone 'Europe/Brussels'), 'YYYY-MM-DD')`,
      firstMails: sql<number>`(count(*) filter (where ${outreachMessages.direction} = 'out' and ${outreachMessages.channel} = 'email' and ${outreachMessages.status} = 'sent' and ${outreachMessages.step} = 1))::int`,
      followUps: sql<number>`(count(*) filter (where ${outreachMessages.direction} = 'out' and ${outreachMessages.channel} = 'email' and ${outreachMessages.status} = 'sent' and ${outreachMessages.step} > 1))::int`,
      answers: sql<number>`(count(*) filter (where ${outreachMessages.direction} = 'in' and coalesce(${outreachMessages.category}, '') not in ${NON_ANSWER}))::int`,
    })
    .from(outreachMessages)
    .where(
      and(
        eq(outreachMessages.workspaceId, workspaceId),
        isNotNull(outreachMessages.sentAt),
        from ? gte(outreachMessages.sentAt, from) : undefined,
      ),
    )
    .groupBy(sql`1`)
    .orderBy(sql`1`);

  if (rows.length === 0) return [];
  const byWeek = new Map(rows.map((r) => [r.week, r]));
  const start = from ?? new Date(`${rows[0]!.week}T12:00:00`);
  return weekKeysBetween(start, new Date()).map(
    (week) => byWeek.get(week) ?? { week, firstMails: 0, followUps: 0, answers: 0 },
  );
}

export type FunnelStep = { label: string; count: number; valueCents: bigint };

async function funnel(tx: Tx, workspaceId: string, cohort: CohortRow[]): Promise<FunnelStep[]> {
  const mailed = cohort.length;
  const answers = cohort.filter(answered).length;
  const steps: FunnelStep[] = [
    { label: "Gemaild", count: mailed, valueCents: 0n },
    { label: "Antwoord", count: answers, valueCents: 0n },
  ];

  const contactIds = cohort.map((r) => r.contactId).filter((c): c is string => Boolean(c));
  const [pipeline] = await tx
    .select({ id: pipelines.id })
    .from(pipelines)
    .where(and(eq(pipelines.workspaceId, workspaceId), eq(pipelines.name, FUNNEL_PIPELINE)))
    .limit(1);
  if (!pipeline || contactIds.length === 0) {
    return [...steps, { label: "Gesprek", count: 0, valueCents: 0n }, { label: "Offerte", count: 0, valueCents: 0n }, { label: "Gewonnen", count: 0, valueCents: 0n }];
  }

  const stages = await tx
    .select({ id: pipelineStages.id, name: pipelineStages.name, kind: pipelineStages.kind, position: pipelineStages.position })
    .from(pipelineStages)
    .where(eq(pipelineStages.pipelineId, pipeline.id))
    .orderBy(asc(pipelineStages.position));
  const posOf = new Map(stages.map((s) => [s.id, s.position]));
  const won = new Set(stages.filter((s) => s.kind === "won").map((s) => s.id));
  const lost = new Set(stages.filter((s) => s.kind === "lost").map((s) => s.id));
  const meeting = stages.find((s) => /gesprek gepland/i.test(s.name));
  const quote = stages.find((s) => /offerte/i.test(s.name));

  const rows = await tx
    .select({ stageId: deals.stageId, stage: deals.stage, valueCents: deals.valueCents })
    .from(deals)
    .where(and(eq(deals.workspaceId, workspaceId), inArray(deals.contactId, contactIds), isNull(deals.deletedAt)));

  // A deal further along the pipeline also counts for the stages before
  // it. How far a lost deal got isn't recorded, so it only counts as an
  // answer.
  const reached = (threshold: number | undefined) =>
    rows.filter((d) => {
      if (threshold === undefined) return false;
      if (d.stage === "won" || (d.stageId && won.has(d.stageId))) return true;
      if (d.stage === "lost" || (d.stageId && lost.has(d.stageId))) return false;
      const pos = d.stageId ? posOf.get(d.stageId) : undefined;
      return pos !== undefined && pos >= threshold;
    });
  const sum = (ds: { valueCents: bigint }[]) => ds.reduce((a, d) => a + d.valueCents, 0n);

  const talks = reached(meeting?.position);
  const quotes = reached(quote?.position);
  const wins = rows.filter((d) => d.stage === "won" || (d.stageId ? won.has(d.stageId) : false));
  return [
    ...steps,
    { label: "Gesprek", count: talks.length, valueCents: sum(talks) },
    { label: "Offerte", count: quotes.length, valueCents: sum(quotes) },
    { label: "Gewonnen", count: wins.length, valueCents: sum(wins) },
  ];
}

export async function getOutreachStats(period: Period) {
  const { userId, workspaceId } = await requireWorkspace();
  const from = periodStart(period);
  return withRLS(userId, async (tx) => {
    const cohort = await loadCohort(tx, workspaceId, from);
    const mailed = cohort.length;
    const answeredRows = cohort.filter(answered);
    return {
      mailed,
      weeks: await weeklySeries(tx, workspaceId, from),
      answerRatio: ratio(answeredRows.length, mailed),
      positiveRatio: ratio(cohort.filter((r) => r.positive).length, mailed),
      bounceRatio: ratio(cohort.filter(bounced).length, mailed),
      optOutRatio: ratio(cohort.filter((r) => r.status === "opted_out").length, mailed),
      bySector: split(cohort, (r) => r.sector),
      byPainPoint: split(cohort, (r) => r.painPoint),
      // At which mail of the sequence did the answer come?
      byStep: split(answeredRows, (r) => `Mail ${Math.min(Math.max(r.step, 1), 3)}`),
      funnel: await funnel(tx, workspaceId, cohort),
    };
  });
}

export type OutreachStats = Awaited<ReturnType<typeof getOutreachStats>>;
