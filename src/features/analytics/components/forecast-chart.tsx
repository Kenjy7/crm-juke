"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { ForecastSummary } from "@/features/analytics/queries";
import { formatCents } from "@/lib/format";

// Weighted and best case are nested, not rival categories: weighted is the
// part of best case we'd bet on. So they stack into one bar (total height =
// best case) in a single hue at two steps, rather than sitting side by side
// as if they were independent series.
const WEIGHTED_FILL = "var(--primary)";
const UPSIDE_FILL = "var(--chart-2)";

export function ForecastChart({
  forecast,
  currency,
}: {
  forecast: ForecastSummary;
  currency: string;
}) {
  const points = forecast.months.map((p) => {
    const upsideCents = p.bestCaseCents - p.weightedCents;
    return {
      label: p.label,
      weighted: Number(p.weightedCents) / 100,
      upside: Number(upsideCents) / 100,
      weightedLabel: formatCents(p.weightedCents, currency),
      bestCaseLabel: formatCents(p.bestCaseCents, currency),
      count: p.count,
    };
  });

  const hasPipeline = points.some((p) => p.weighted > 0 || p.upside > 0);
  const runRate = Number(forecast.runRateCents) / 100;
  const showRunRate = runRate > 0 && forecast.runRateMonths > 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Forecast — next 6 months</CardTitle>
        <CardDescription>
          {hasPipeline ? (
            <>
              <span className="text-foreground font-mono tabular-nums">
                {formatCents(forecast.weightedTotalCents, currency)}
              </span>{" "}
              weighted ·{" "}
              <span className="font-mono tabular-nums">
                {formatCents(forecast.bestCaseTotalCents, currency)}
              </span>{" "}
              if everything lands.
            </>
          ) : (
            "Open deals grouped by expected close date."
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="h-72">
        {!hasPipeline ? (
          <p className="text-muted-foreground flex h-full items-center justify-center text-sm">
            No open deals with an expected close date in the next 6 months.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={points}
              margin={{ top: 12, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="currentColor"
                strokeOpacity={0.1}
              />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: "currentColor", opacity: 0.6 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: "currentColor", opacity: 0.6 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(v) =>
                  v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`
                }
              />
              <Tooltip
                cursor={{ fill: "currentColor", fillOpacity: 0.05 }}
                contentStyle={{
                  background: "var(--popover)",
                  border: "1px solid var(--border)",
                  borderRadius: 8,
                  fontSize: 12,
                }}
                formatter={(_v, name, p) => {
                  type Payload = {
                    weightedLabel: string;
                    bestCaseLabel: string;
                    count: number;
                  };
                  const payload = p?.payload as Payload | undefined;
                  if (name === "Weighted") {
                    return [
                      payload?.weightedLabel ?? "",
                      `Weighted · ${payload?.count ?? 0} deals`,
                    ];
                  }
                  return [payload?.bestCaseLabel ?? "", "Best case"];
                }}
              />
              <Legend
                verticalAlign="top"
                align="right"
                height={28}
                iconType="circle"
                wrapperStyle={{ fontSize: 12 }}
              />
              {showRunRate && (
                <ReferenceLine
                  y={runRate}
                  stroke="currentColor"
                  strokeOpacity={0.45}
                  strokeDasharray="4 4"
                  label={{
                    value: `Run rate · ${formatCents(
                      forecast.runRateCents,
                      currency,
                    )}/mo`,
                    position: "insideTopLeft",
                    fontSize: 11,
                    fill: "currentColor",
                    opacity: 0.7,
                  }}
                />
              )}
              {/* 2px surface-colored ring keeps the stacked segments apart. */}
              <Bar
                dataKey="weighted"
                name="Weighted"
                stackId="forecast"
                fill={WEIGHTED_FILL}
                stroke="var(--card)"
                strokeWidth={2}
              />
              <Bar
                dataKey="upside"
                name="Upside"
                stackId="forecast"
                fill={UPSIDE_FILL}
                fillOpacity={0.45}
                stroke="var(--card)"
                strokeWidth={2}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
      {(showRunRate ||
        forecast.unscheduledCount > 0 ||
        forecast.overdueCount > 0) && (
        <div className="text-muted-foreground border-t px-6 py-3 text-xs">
          {showRunRate && (
            <p>
              History closed{" "}
              <span className="font-mono tabular-nums">
                {formatCents(forecast.runRateCents, currency)}
              </span>{" "}
              per month on average over the last {forecast.runRateMonths} months
              {forecast.trendPct !== null && (
                <>
                  {" "}
                  — last 3 months are{" "}
                  <span
                    className={
                      forecast.trendPct >= 0
                        ? "text-foreground"
                        : "text-destructive"
                    }
                  >
                    {forecast.trendPct >= 0 ? "+" : ""}
                    {forecast.trendPct}%
                  </span>{" "}
                  against the 3 before
                </>
              )}
              .
            </p>
          )}
          {forecast.overdueCount > 0 && (
            <p className="mt-1">
              <span className="text-destructive">
                {forecast.overdueCount} open{" "}
                {forecast.overdueCount === 1 ? "deal" : "deals"} worth{" "}
                <span className="font-mono tabular-nums">
                  {formatCents(forecast.overdueCents, currency)}
                </span>
              </span>{" "}
              {forecast.overdueCount === 1 ? "is" : "are"} past their expected
              close date — not counted above.
            </p>
          )}
          {forecast.unscheduledCount > 0 && (
            <p className="mt-1">
              {forecast.unscheduledCount} open{" "}
              {forecast.unscheduledCount === 1 ? "deal" : "deals"} worth{" "}
              <span className="font-mono tabular-nums">
                {formatCents(forecast.unscheduledCents, currency)}
              </span>{" "}
              {forecast.unscheduledCount === 1 ? "has" : "have"} no expected
              close date and {forecast.unscheduledCount === 1 ? "is" : "are"}{" "}
              missing from this forecast.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
