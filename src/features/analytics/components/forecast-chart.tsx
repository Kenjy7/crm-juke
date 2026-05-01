"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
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
import { formatCents } from "@/lib/format";

type Point = {
  key: string;
  label: string;
  valueCents: bigint;
  count: number;
};

export function ForecastChart({
  data,
  currency,
}: {
  data: Point[];
  currency: string;
}) {
  const points = data.map((p) => ({
    label: p.label,
    value: Number(p.valueCents) / 100,
    formatted: formatCents(p.valueCents, currency),
    count: p.count,
  }));

  const allZero = points.every((p) => p.value === 0);
  const total = data.reduce((sum, p) => sum + p.valueCents, 0n);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Forecast — next 6 months</CardTitle>
        <CardDescription>
          Open deals grouped by expected close date.{" "}
          {!allZero && (
            <span className="text-foreground font-mono tabular-nums">
              {formatCents(total, currency)} total
            </span>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="h-72">
        {allZero ? (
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
                formatter={(_v, _n, p) => {
                  type Payload = { formatted: string; count: number };
                  const payload = p?.payload as Payload | undefined;
                  return [
                    payload?.formatted ?? "",
                    `${payload?.count ?? 0} expected`,
                  ];
                }}
              />
              <Bar
                dataKey="value"
                fill="var(--primary)"
                fillOpacity={0.5}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}
