import "server-only";
import { and, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { requireUser, requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import {
  companies,
  deals,
  pipelineStages,
  quotes,
  workspaces,
} from "@/lib/db/schema";
import type { DealStage } from "@/features/deals/schemas";
import type { QuoteStatus } from "@/features/quotes/schemas";

const MS_PER_DAY = 1000 * 60 * 60 * 24;

const OPEN_STAGES: DealStage[] = ["new", "qualified", "proposal"];

// Fallback win probability per legacy stage, used when a deal isn't on a
// custom pipeline (stageId null) or its stage was deleted. Custom pipeline
// stages carry their own `probability`, which always wins.
const FALLBACK_PROBABILITY: Record<DealStage, number> = {
  new: 10,
  qualified: 30,
  proposal: 60,
  won: 100,
  lost: 0,
};

// A won deal's revenue belongs to the month it closed. `closedAt` is only
// set from the moment stage changes started recording it, so fall back to
// `updatedAt` for older rows — but never to "now", which is what reading
// updatedAt alone would effectively do after any later edit.
const closedAtExpr = sql<Date>`coalesce(${deals.closedAt}, ${deals.updatedAt})`;

function weightCents(valueCents: bigint, probabilityPct: number): bigint {
  return (valueCents * BigInt(Math.round(probabilityPct))) / 100n;
}

function monthsAgo(n: number): Date {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - n);
  d.setUTCDate(1);
  d.setUTCHours(0, 0, 0, 0);
  return d;
}

function startOfYear(): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
}

function monthKey(d: Date): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function buildMonthSeries(months: number): { key: string; label: string }[] {
  const series: { key: string; label: string }[] = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    series.push({
      key: monthKey(d),
      label: d.toLocaleString("en-GB", { month: "short", year: "2-digit" }),
    });
  }
  return series;
}

function buildForwardMonthSeries(
  months: number,
): { key: string; label: string }[] {
  const series: { key: string; label: string }[] = [];
  const now = new Date();
  for (let i = 0; i < months; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1));
    series.push({
      key: monthKey(d),
      label: d.toLocaleString("en-GB", { month: "short", year: "2-digit" }),
    });
  }
  return series;
}

export type AnalyticsHeadline = {
  openPipelineCents: bigint;
  wonYtdCents: bigint;
  averageDealCents: bigint;
  winRatePct: number; // 0..100
  quoteAcceptanceRatePct: number;
  totalDealsOpen: number;
  totalDealsWonYtd: number;
  averageDaysToClose: number | null;
};

export type ForecastPoint = {
  key: string;
  label: string;
  /** Deal value discounted by each deal's stage probability. */
  weightedCents: bigint;
  /** Undiscounted value — everything closing that month if it all lands. */
  bestCaseCents: bigint;
  count: number;
};

export type ForecastSummary = {
  months: ForecastPoint[];
  weightedTotalCents: bigint;
  bestCaseTotalCents: bigint;
  /** Open deals with no expected close date — invisible to the forecast. */
  unscheduledCents: bigint;
  unscheduledCount: number;
  /** Open deals whose expected close date has already passed. */
  overdueCents: bigint;
  overdueCount: number;
  /** Average won revenue per month over completed months (history). */
  runRateCents: bigint;
  runRateMonths: number;
  /** Last 3 completed months vs the 3 before them, in percent. */
  trendPct: number | null;
};

export type TeamMemberPerformance = {
  userId: string | null;
  label: string;
  wonCents: bigint;
  wonCount: number;
  lostCount: number;
  winRatePct: number;
  openPipelineCents: bigint;
  openCount: number;
  weightedForecastCents: bigint;
  avgDaysToClose: number | null;
};

export type AnalyticsData = {
  currency: string;
  availableCurrencies: string[];
  headline: AnalyticsHeadline;
  pipelineByStage: { stage: DealStage; count: number; valueCents: bigint }[];
  wonByMonth: { key: string; label: string; valueCents: bigint; count: number }[];
  forecast: ForecastSummary;
  team: TeamMemberPerformance[];
  closeReasons: {
    reason: string;
    won: number;
    lost: number;
    valueWonCents: bigint;
  }[];
  quotesByStatus: { status: QuoteStatus; count: number; valueCents: bigint }[];
  topCustomers: {
    id: string;
    name: string;
    deals: number;
    valueCents: bigint;
  }[];
};

export async function loadAnalytics(opts: {
  currency?: string;
} = {}): Promise<AnalyticsData> {
  const user = await requireUser();
  const { workspaceId } = await requireWorkspace();

  return withRLS(user.id, async (tx) => {
    // Discover which currencies the workspace actually has data in. We treat
    // each currency as a separate world for analytics (otherwise summing
    // EUR + USD numerically makes no sense).
    const [dealCurrencyRows, quoteCurrencyRows, [workspaceRow]] =
      await Promise.all([
        tx
          .selectDistinct({ currency: deals.currency })
          .from(deals)
          .where(isNull(deals.deletedAt)),
        tx
          .selectDistinct({ currency: quotes.currency })
          .from(quotes)
          .where(isNull(quotes.deletedAt)),
        tx
          .select({ defaultCurrency: workspaces.defaultCurrency })
          .from(workspaces)
          .where(eq(workspaces.id, workspaceId))
          .limit(1),
      ]);
    const availableCurrencies = Array.from(
      new Set([
        ...dealCurrencyRows.map((r) => r.currency),
        ...quoteCurrencyRows.map((r) => r.currency),
      ]),
    ).sort();

    const fallback = workspaceRow?.defaultCurrency ?? "EUR";
    const currency =
      opts.currency && availableCurrencies.includes(opts.currency)
        ? opts.currency
        : availableCurrencies.includes(fallback)
          ? fallback
          : (availableCurrencies[0] ?? fallback);

    const yearStart = startOfYear();
    const sixMonthsAgo = monthsAgo(11); // 12-month window inclusive of current

    const forecastEnd = new Date(
      Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth() + 6, 0),
    );

    const [
      pipelineRows,
      closedRecentRows,
      openRows,
      stageProbabilityRows,
      memberRows,
      closeReasonRows,
      quoteRows,
      topCustomerRows,
    ] = await Promise.all([
      tx
        .select({
          stage: deals.stage,
          count: sql<number>`count(*)::int`,
          valueCents: sql<bigint>`coalesce(sum(${deals.valueCents}), 0)::bigint`,
        })
        .from(deals)
        .where(and(isNull(deals.deletedAt), eq(deals.currency, currency)))
        .groupBy(deals.stage),

      // Deals closed (won or lost) over the last 12 months. YTD is a strict
      // subset of this window, so we filter once on the client to derive the
      // YTD rows instead of running a second SQL query for the same data.
      // Lost rows come along for the per-rep win rate.
      tx
        .select({
          ownerId: deals.ownerId,
          stage: deals.stage,
          valueCents: deals.valueCents,
          createdAt: deals.createdAt,
          closedAt: closedAtExpr,
        })
        .from(deals)
        .where(
          and(
            isNull(deals.deletedAt),
            inArray(deals.stage, ["won", "lost"]),
            eq(deals.currency, currency),
            // The bound value needs an explicit type: inside a raw `sql`
            // template Drizzle has no column to infer one from, and the
            // driver refuses to serialise a bare Date.
            sql`${closedAtExpr} >= ${sixMonthsAgo.toISOString()}::timestamptz`,
          ),
        ),

      // Every open deal — feeds the forecast (those with an expected close
      // date inside the window), the per-rep pipeline, and the count of
      // deals that carry no date at all.
      tx
        .select({
          ownerId: deals.ownerId,
          stage: deals.stage,
          stageId: deals.stageId,
          valueCents: deals.valueCents,
          expectedCloseDate: deals.expectedCloseDate,
        })
        .from(deals)
        .where(
          and(
            isNull(deals.deletedAt),
            inArray(deals.stage, OPEN_STAGES),
            eq(deals.currency, currency),
          ),
        ),

      tx
        .select({
          id: pipelineStages.id,
          probability: pipelineStages.probability,
        })
        .from(pipelineStages)
        .where(eq(pipelineStages.workspaceId, workspaceId)),

      // Member emails for the team report. The same RPC the members page
      // uses — run inside this transaction so we don't nest withRLS.
      tx.execute<{ user_id: string; email: string }>(
        sql`SELECT user_id, email FROM public.list_workspace_members(${workspaceId}::uuid)`,
      ),

      // Won/lost deals grouped by close reason — for the playbook.
      tx
        .select({
          stage: deals.stage,
          closeReason: deals.closeReason,
          valueCents: deals.valueCents,
        })
        .from(deals)
        .where(
          and(
            isNull(deals.deletedAt),
            inArray(deals.stage, ["won", "lost"]),
            eq(deals.currency, currency),
            isNotNull(deals.closeReason),
          ),
        ),

      tx
        .select({
          status: quotes.status,
          count: sql<number>`count(*)::int`,
          valueCents: sql<bigint>`coalesce(sum(${quotes.totalCents}), 0)::bigint`,
        })
        .from(quotes)
        .where(and(isNull(quotes.deletedAt), eq(quotes.currency, currency)))
        .groupBy(quotes.status),

      tx
        .select({
          id: companies.id,
          name: companies.name,
          deals: sql<number>`count(${deals.id})::int`,
          valueCents: sql<bigint>`coalesce(sum(${deals.valueCents}), 0)::bigint`,
        })
        .from(companies)
        .leftJoin(
          deals,
          and(
            eq(deals.companyId, companies.id),
            isNull(deals.deletedAt),
            eq(deals.currency, currency),
          ),
        )
        .where(isNull(companies.deletedAt))
        .groupBy(companies.id, companies.name)
        .orderBy(desc(sql`coalesce(sum(${deals.valueCents}), 0)`))
        .limit(10),
    ]);

    // Normalise the rows the driver hands back: `closedAt` comes from a raw
    // SQL expression, so Drizzle's timestamp parser doesn't run on it.
    const closedRows = closedRecentRows.map((r) => ({
      ...r,
      closedAt:
        r.closedAt instanceof Date ? r.closedAt : new Date(r.closedAt),
    }));
    const wonRecentRows = closedRows.filter((r) => r.stage === "won");

    // Headline numbers ---------------------------------------------------
    const openPipelineCents = pipelineRows
      .filter((r) => OPEN_STAGES.includes(r.stage))
      .reduce((sum, r) => sum + BigInt(r.valueCents ?? 0), 0n);

    const totalDealsOpen = pipelineRows
      .filter((r) => OPEN_STAGES.includes(r.stage))
      .reduce((sum, r) => sum + r.count, 0);

    const wonCount = pipelineRows.find((r) => r.stage === "won")?.count ?? 0;
    const lostCount = pipelineRows.find((r) => r.stage === "lost")?.count ?? 0;
    const winRatePct =
      wonCount + lostCount > 0
        ? Math.round((wonCount / (wonCount + lostCount)) * 100)
        : 0;

    // YTD subset — derived from the 12-month window we already fetched.
    const wonAllRows = wonRecentRows.filter((r) => r.closedAt >= yearStart);

    const wonYtdCents = wonAllRows.reduce(
      (sum, r) => sum + r.valueCents,
      0n,
    );
    const totalDealsWonYtd = wonAllRows.length;
    const averageDealCents =
      wonAllRows.length > 0
        ? wonYtdCents / BigInt(wonAllRows.length)
        : 0n;

    const avgDays =
      wonAllRows.length > 0
        ? Math.round(
            wonAllRows.reduce(
              (sum, r) =>
                sum +
                (r.closedAt.getTime() - r.createdAt.getTime()) / MS_PER_DAY,
              0,
            ) / wonAllRows.length,
          )
        : null;

    // Quote acceptance rate ---------------------------------------------
    const sentLike = quoteRows
      .filter((r) =>
        (["sent", "accepted", "rejected", "expired"] as QuoteStatus[]).includes(
          r.status,
        ),
      )
      .reduce((sum, r) => sum + r.count, 0);
    const acceptedCount =
      quoteRows.find((r) => r.status === "accepted")?.count ?? 0;
    const quoteAcceptanceRatePct =
      sentLike > 0 ? Math.round((acceptedCount / sentLike) * 100) : 0;

    // Won-by-month trend -------------------------------------------------
    const monthSeries = buildMonthSeries(12);
    const monthMap = new Map<
      string,
      { valueCents: bigint; count: number }
    >();
    for (const m of monthSeries) {
      monthMap.set(m.key, { valueCents: 0n, count: 0 });
    }
    for (const row of wonRecentRows) {
      const key = monthKey(row.closedAt);
      const bucket = monthMap.get(key);
      if (bucket) {
        bucket.valueCents += row.valueCents;
        bucket.count += 1;
      }
    }

    // Forecast (next 6 months including current) ----------------------
    //
    // Two numbers per month, because one alone misleads: the best case (every
    // open deal lands at full value) and the weighted case (each deal counted
    // at its stage's win probability). Reality lands between them, and the
    // run rate below says which end history supports.
    const probabilityByStageId = new Map(
      stageProbabilityRows.map((s) => [s.id, s.probability]),
    );
    const probabilityOf = (row: {
      stage: DealStage;
      stageId: string | null;
    }): number =>
      (row.stageId ? probabilityByStageId.get(row.stageId) : undefined) ??
      FALLBACK_PROBABILITY[row.stage];

    const forecastSeries = buildForwardMonthSeries(6);
    const forecastMap = new Map<
      string,
      { weightedCents: bigint; bestCaseCents: bigint; count: number }
    >();
    for (const m of forecastSeries) {
      forecastMap.set(m.key, {
        weightedCents: 0n,
        bestCaseCents: 0n,
        count: 0,
      });
    }

    let unscheduledCents = 0n;
    let unscheduledCount = 0;
    let overdueCents = 0n;
    let overdueCount = 0;
    const forecastCutoff = forecastEnd.toISOString().slice(0, 10);

    for (const row of openRows) {
      if (!row.expectedCloseDate) {
        unscheduledCents += row.valueCents;
        unscheduledCount += 1;
        continue;
      }
      if (row.expectedCloseDate > forecastCutoff) continue;
      const bucket = forecastMap.get(
        monthKey(new Date(row.expectedCloseDate + "T00:00:00Z")),
      );
      // Expected close date already gone by — the deal is still open, so it
      // belongs to nobody's month. Counted separately rather than dropped,
      // because a pile of slipped deals is exactly what a forecast hides.
      if (!bucket) {
        overdueCents += row.valueCents;
        overdueCount += 1;
        continue;
      }
      bucket.weightedCents += weightCents(row.valueCents, probabilityOf(row));
      bucket.bestCaseCents += row.valueCents;
      bucket.count += 1;
    }

    const forecastMonths: ForecastPoint[] = forecastSeries.map((m) => ({
      key: m.key,
      label: m.label,
      ...forecastMap.get(m.key)!,
    }));

    // Historical baseline: what the team actually closes per month. Only
    // completed months count — including the running month would drag the
    // average down by however far into it we are.
    const currentKey = monthKey(new Date());
    const completedMonths = monthSeries.filter((m) => m.key !== currentKey);
    const completedTotals = completedMonths.map(
      (m) => monthMap.get(m.key)?.valueCents ?? 0n,
    );
    const runRateCents =
      completedTotals.length > 0
        ? completedTotals.reduce((sum, v) => sum + v, 0n) /
          BigInt(completedTotals.length)
        : 0n;

    // Trend: the last 3 completed months against the 3 before them.
    const last3 = completedTotals.slice(-3).reduce((s, v) => s + v, 0n);
    const prev3 = completedTotals.slice(-6, -3).reduce((s, v) => s + v, 0n);
    const trendPct =
      prev3 > 0n
        ? Math.round((Number(last3 - prev3) / Number(prev3)) * 100)
        : null;

    const forecast: ForecastSummary = {
      months: forecastMonths,
      weightedTotalCents: forecastMonths.reduce(
        (sum, m) => sum + m.weightedCents,
        0n,
      ),
      bestCaseTotalCents: forecastMonths.reduce(
        (sum, m) => sum + m.bestCaseCents,
        0n,
      ),
      unscheduledCents,
      unscheduledCount,
      overdueCents,
      overdueCount,
      runRateCents,
      runRateMonths: completedTotals.length,
      trendPct,
    };

    // Sales team performance --------------------------------------------
    const emailByUserId = new Map(
      memberRows.map((r) => [r.user_id, r.email]),
    );
    type TeamAccumulator = {
      wonCents: bigint;
      wonCount: number;
      lostCount: number;
      openPipelineCents: bigint;
      openCount: number;
      weightedForecastCents: bigint;
      daysToCloseTotal: number;
    };
    const teamMap = new Map<string, TeamAccumulator>();
    const teamBucket = (ownerId: string | null): TeamAccumulator => {
      const key = ownerId ?? "";
      let bucket = teamMap.get(key);
      if (!bucket) {
        bucket = {
          wonCents: 0n,
          wonCount: 0,
          lostCount: 0,
          openPipelineCents: 0n,
          openCount: 0,
          weightedForecastCents: 0n,
          daysToCloseTotal: 0,
        };
        teamMap.set(key, bucket);
      }
      return bucket;
    };

    // Won/lost over the same 12-month window as the rest of this page.
    for (const row of closedRows) {
      const bucket = teamBucket(row.ownerId);
      if (row.stage === "won") {
        bucket.wonCents += row.valueCents;
        bucket.wonCount += 1;
        bucket.daysToCloseTotal +=
          (row.closedAt.getTime() - row.createdAt.getTime()) / MS_PER_DAY;
      } else {
        bucket.lostCount += 1;
      }
    }
    for (const row of openRows) {
      const bucket = teamBucket(row.ownerId);
      bucket.openPipelineCents += row.valueCents;
      bucket.openCount += 1;
      bucket.weightedForecastCents += weightCents(
        row.valueCents,
        probabilityOf(row),
      );
    }

    const team: TeamMemberPerformance[] = [...teamMap.entries()]
      .map(([key, b]) => {
        const userId = key === "" ? null : key;
        const closed = b.wonCount + b.lostCount;
        return {
          userId,
          label:
            userId === null
              ? "Unassigned"
              : (emailByUserId.get(userId) ?? "Former member"),
          wonCents: b.wonCents,
          wonCount: b.wonCount,
          lostCount: b.lostCount,
          winRatePct: closed > 0 ? Math.round((b.wonCount / closed) * 100) : 0,
          openPipelineCents: b.openPipelineCents,
          openCount: b.openCount,
          weightedForecastCents: b.weightedForecastCents,
          avgDaysToClose:
            b.wonCount > 0
              ? Math.round(b.daysToCloseTotal / b.wonCount)
              : null,
        };
      })
      .sort((a, b) =>
        a.wonCents === b.wonCents
          ? Number(b.openPipelineCents - a.openPipelineCents)
          : Number(b.wonCents - a.wonCents),
      );

    // Close reasons aggregation -----------------------------------------
    const reasonMap = new Map<
      string,
      { won: number; lost: number; valueWonCents: bigint }
    >();
    for (const row of closeReasonRows) {
      const reason = row.closeReason ?? "Unknown";
      const bucket = reasonMap.get(reason) ?? {
        won: 0,
        lost: 0,
        valueWonCents: 0n,
      };
      if (row.stage === "won") {
        bucket.won += 1;
        bucket.valueWonCents += row.valueCents;
      } else if (row.stage === "lost") {
        bucket.lost += 1;
      }
      reasonMap.set(reason, bucket);
    }
    const closeReasons = [...reasonMap.entries()]
      .map(([reason, b]) => ({ reason, ...b }))
      .sort((a, b) => b.won + b.lost - (a.won + a.lost));

    return {
      currency,
      availableCurrencies:
        availableCurrencies.length > 0 ? availableCurrencies : [fallback],
      headline: {
        openPipelineCents,
        wonYtdCents,
        averageDealCents,
        winRatePct,
        quoteAcceptanceRatePct,
        totalDealsOpen,
        totalDealsWonYtd,
        averageDaysToClose: avgDays,
      },
      pipelineByStage: pipelineRows.map((r) => ({
        stage: r.stage,
        count: r.count,
        valueCents: BigInt(r.valueCents ?? 0),
      })),
      wonByMonth: monthSeries.map((m) => ({
        key: m.key,
        label: m.label,
        valueCents: monthMap.get(m.key)!.valueCents,
        count: monthMap.get(m.key)!.count,
      })),
      forecast,
      team,
      closeReasons,
      quotesByStatus: quoteRows.map((r) => ({
        status: r.status,
        count: r.count,
        valueCents: BigInt(r.valueCents ?? 0),
      })),
      topCustomers: topCustomerRows
        .filter((r) => r.deals > 0)
        .map((r) => ({
          id: r.id,
          name: r.name,
          deals: r.deals,
          valueCents: BigInt(r.valueCents ?? 0),
        })),
    };
  });
}
