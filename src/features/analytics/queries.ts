import "server-only";
import { and, desc, eq, gte, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm";
import { requireUser, requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { companies, deals, quotes, workspaces } from "@/lib/db/schema";
import type { DealStage } from "@/features/deals/schemas";
import type { QuoteStatus } from "@/features/quotes/schemas";

const MS_PER_DAY = 1000 * 60 * 60 * 24;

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

export type AnalyticsData = {
  currency: string;
  availableCurrencies: string[];
  headline: AnalyticsHeadline;
  pipelineByStage: { stage: DealStage; count: number; valueCents: bigint }[];
  wonByMonth: { key: string; label: string; valueCents: bigint; count: number }[];
  forecastByMonth: {
    key: string;
    label: string;
    valueCents: bigint;
    count: number;
  }[];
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
      wonRecentRows,
      forecastRows,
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

      // Won deals over the last 12 months. YTD is a strict subset of this
      // window (yearStart is always >= sixMonthsAgo), so we filter once on
      // the client to derive `wonAllRows` instead of running a second SQL
      // query for the same rows.
      tx
        .select({
          valueCents: deals.valueCents,
          createdAt: deals.createdAt,
          updatedAt: deals.updatedAt,
        })
        .from(deals)
        .where(
          and(
            isNull(deals.deletedAt),
            eq(deals.stage, "won"),
            eq(deals.currency, currency),
            gte(deals.updatedAt, sixMonthsAgo),
          ),
        ),

      // Open deals with an expected close date within the next 6 months —
      // the forecast.
      tx
        .select({
          valueCents: deals.valueCents,
          expectedCloseDate: deals.expectedCloseDate,
        })
        .from(deals)
        .where(
          and(
            isNull(deals.deletedAt),
            inArray(deals.stage, ["new", "qualified", "proposal"]),
            eq(deals.currency, currency),
            isNotNull(deals.expectedCloseDate),
            lte(deals.expectedCloseDate, forecastEnd.toISOString().slice(0, 10)),
          ),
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

    // Headline numbers ---------------------------------------------------
    const openStages: DealStage[] = ["new", "qualified", "proposal"];
    const openPipelineCents = pipelineRows
      .filter((r) => openStages.includes(r.stage))
      .reduce((sum, r) => sum + BigInt(r.valueCents ?? 0), 0n);

    const totalDealsOpen = pipelineRows
      .filter((r) => openStages.includes(r.stage))
      .reduce((sum, r) => sum + r.count, 0);

    const wonCount = pipelineRows.find((r) => r.stage === "won")?.count ?? 0;
    const lostCount = pipelineRows.find((r) => r.stage === "lost")?.count ?? 0;
    const winRatePct =
      wonCount + lostCount > 0
        ? Math.round((wonCount / (wonCount + lostCount)) * 100)
        : 0;

    // YTD subset — derived from the 12-month window we already fetched.
    const wonAllRows = wonRecentRows.filter(
      (r) => r.updatedAt >= yearStart,
    );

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
                (r.updatedAt.getTime() - r.createdAt.getTime()) / MS_PER_DAY,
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
      const key = monthKey(row.updatedAt);
      const bucket = monthMap.get(key);
      if (bucket) {
        bucket.valueCents += row.valueCents;
        bucket.count += 1;
      }
    }

    // Forecast (next 6 months including current) ----------------------
    const forecastSeries = buildForwardMonthSeries(6);
    const forecastMap = new Map<
      string,
      { valueCents: bigint; count: number }
    >();
    for (const m of forecastSeries) {
      forecastMap.set(m.key, { valueCents: 0n, count: 0 });
    }
    for (const row of forecastRows) {
      if (!row.expectedCloseDate) continue;
      const d = new Date(row.expectedCloseDate + "T00:00:00Z");
      const key = monthKey(d);
      const bucket = forecastMap.get(key);
      if (bucket) {
        bucket.valueCents += row.valueCents;
        bucket.count += 1;
      }
    }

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
      forecastByMonth: forecastSeries.map((m) => ({
        key: m.key,
        label: m.label,
        valueCents: forecastMap.get(m.key)!.valueCents,
        count: forecastMap.get(m.key)!.count,
      })),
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
