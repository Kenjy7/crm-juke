import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCents } from "@/lib/format";
import { cn } from "@/lib/utils";

type Row = {
  reason: string;
  won: number;
  lost: number;
  valueWonCents: bigint;
};

export function CloseReasonsChart({
  rows,
  currency,
}: {
  rows: Row[];
  currency: string;
}) {
  if (rows.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Win / loss reasons</CardTitle>
          <CardDescription>
            Pick a reason every time you close a deal — patterns show up here.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex h-48 items-center justify-center">
          <p className="text-muted-foreground text-sm">
            No reasons captured yet.
          </p>
        </CardContent>
      </Card>
    );
  }

  const maxTotal = Math.max(...rows.map((r) => r.won + r.lost), 1);
  const totalWon = rows.reduce((s, r) => s + r.won, 0);
  const totalLost = rows.reduce((s, r) => s + r.lost, 0);
  const winRate =
    totalWon + totalLost > 0
      ? Math.round((totalWon / (totalWon + totalLost)) * 100)
      : 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Win / loss reasons</CardTitle>
        <CardDescription>
          {totalWon} won · {totalLost} lost · {winRate}% win rate
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {rows.map((r) => {
          const total = r.won + r.lost;
          const wonPct = (r.won / maxTotal) * 100;
          const lostPct = (r.lost / maxTotal) * 100;
          return (
            <div key={r.reason} className="space-y-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium truncate">{r.reason}</span>
                <span className="text-muted-foreground tabular-nums text-xs">
                  {r.won}W · {r.lost}L
                  {r.valueWonCents > 0n && (
                    <>
                      {" · "}
                      <span className="font-mono">
                        {formatCents(r.valueWonCents, currency)}
                      </span>
                    </>
                  )}
                </span>
              </div>
              <div className="bg-muted/50 flex h-2 w-full overflow-hidden rounded-full">
                <div
                  className={cn(
                    "bg-emerald-500/70",
                    "transition-all",
                  )}
                  style={{ width: `${wonPct}%` }}
                  aria-label={`${r.won} won`}
                />
                <div
                  className={cn(
                    "bg-rose-500/70",
                    "transition-all",
                  )}
                  style={{ width: `${lostPct}%` }}
                  aria-label={`${r.lost} lost`}
                />
              </div>
              {total > 0 && (
                <p className="text-muted-foreground text-xs">
                  {Math.round((r.won / total) * 100)}% win rate when this comes up
                </p>
              )}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
