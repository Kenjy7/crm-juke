import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { QUOTE_STATUS_LABELS } from "@/features/quotes/components/status-badge";
import {
  QUOTE_STATUSES,
  type QuoteStatus,
} from "@/features/quotes/schemas";
import { formatCents } from "@/lib/format";

type Row = { status: QuoteStatus; count: number; valueCents: bigint };

const STATUS_COLOR: Record<QuoteStatus, string> = {
  draft: "bg-zinc-400",
  sent: "bg-blue-500",
  accepted: "bg-emerald-500",
  rejected: "bg-rose-500",
  expired: "bg-amber-500",
};

export function QuoteFunnel({
  rows,
  currency,
}: {
  rows: Row[];
  currency: string;
}) {
  const byStatus: Record<QuoteStatus, Row> = {
    draft: { status: "draft", count: 0, valueCents: 0n },
    sent: { status: "sent", count: 0, valueCents: 0n },
    accepted: { status: "accepted", count: 0, valueCents: 0n },
    rejected: { status: "rejected", count: 0, valueCents: 0n },
    expired: { status: "expired", count: 0, valueCents: 0n },
  };
  for (const r of rows) byStatus[r.status] = r;

  const totalCount = QUOTE_STATUSES.reduce(
    (sum, s) => sum + byStatus[s].count,
    0,
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Quote funnel</CardTitle>
      </CardHeader>
      <CardContent>
        {totalCount === 0 ? (
          <p className="text-muted-foreground text-sm">No quotes yet.</p>
        ) : (
          <div className="space-y-2">
            {QUOTE_STATUSES.map((status) => {
              const row = byStatus[status];
              const pct =
                totalCount === 0 ? 0 : Math.round((row.count / totalCount) * 100);
              return (
                <div
                  key={status}
                  className="grid grid-cols-[6rem_1fr_5rem_8rem] items-center gap-3 text-sm"
                >
                  <span className="text-muted-foreground">
                    {QUOTE_STATUS_LABELS[status]}
                  </span>
                  <div className="bg-muted h-5 overflow-hidden rounded-md">
                    <div
                      className={`h-full ${STATUS_COLOR[status]}`}
                      style={{ width: `${row.count === 0 ? 0 : Math.max(2, pct)}%` }}
                    />
                  </div>
                  <span className="text-muted-foreground text-right text-xs">
                    {row.count} ({pct}%)
                  </span>
                  <span className="font-mono text-right tabular-nums">
                    {formatCents(row.valueCents, currency)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
