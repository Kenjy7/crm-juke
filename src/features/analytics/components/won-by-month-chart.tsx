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

export function WonByMonthChart({
  data,
  currency,
}: {
  data: Point[];
  currency: string;
}) {
  // Recharts can't handle bigint; convert to a plain number of currency units
  // for the y-axis. We keep the formatted string for the tooltip.
  const points = data.map((p) => ({
    label: p.label,
    value: Number(p.valueCents) / 100,
    formatted: formatCents(p.valueCents, currency),
    count: p.count,
  }));

  const allZero = points.every((p) => p.value === 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Won deals — last 12 months</CardTitle>
      </CardHeader>
      <CardContent className="h-72">
        {allZero ? (
          <p className="text-muted-foreground flex h-full items-center justify-center text-sm">
            No deals closed in the last 12 months yet.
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
                    `${payload?.count ?? 0} won`,
                  ];
                }}
              />
              <Bar
                dataKey="value"
                fill="var(--primary)"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </CardContent>
    </Card>
  );
}
