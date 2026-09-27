import { Users } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { TeamMemberPerformance } from "@/features/analytics/queries";
import { formatCents } from "@/lib/format";

export function TeamPerformance({
  rows,
  currency,
}: {
  rows: TeamMemberPerformance[];
  currency: string;
}) {
  const wonTotal = rows.reduce((sum, r) => sum + r.wonCents, 0n);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Sales team</CardTitle>
        <CardDescription>
          Won over the last 12 months, plus what each rep still has open.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <div className="text-muted-foreground flex flex-col items-center gap-2 py-8 text-center text-sm">
            <Users className="size-5" />
            <p>No deals to report on yet.</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rep</TableHead>
                <TableHead className="text-right">Won</TableHead>
                <TableHead className="text-right">Win rate</TableHead>
                <TableHead className="text-right">Open pipeline</TableHead>
                <TableHead className="text-right">Weighted</TableHead>
                <TableHead className="text-right">Avg. days</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => {
                // Share of total won revenue, drawn as a bar behind the name
                // so the ranking is readable without scanning the numbers.
                const share =
                  wonTotal > 0n
                    ? Number((r.wonCents * 1000n) / wonTotal) / 10
                    : 0;
                return (
                  <TableRow key={r.userId ?? "unassigned"}>
                    <TableCell className="relative max-w-[16rem]">
                      <span
                        aria-hidden
                        className="bg-primary/10 absolute inset-y-1 left-0 rounded-sm"
                        style={{ width: `${share}%` }}
                      />
                      <span
                        className={
                          r.userId === null
                            ? "text-muted-foreground relative truncate"
                            : "relative truncate font-medium"
                        }
                      >
                        {r.label}
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {formatCents(r.wonCents, currency)}
                      <span className="text-muted-foreground ml-1 text-xs">
                        ({r.wonCount})
                      </span>
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {r.wonCount + r.lostCount > 0 ? (
                        `${r.winRatePct}%`
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right font-mono tabular-nums">
                      {formatCents(r.openPipelineCents, currency)}
                      <span className="text-muted-foreground ml-1 text-xs">
                        ({r.openCount})
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground text-right font-mono tabular-nums">
                      {formatCents(r.weightedForecastCents, currency)}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-right font-mono tabular-nums">
                      {r.avgDaysToClose ?? "—"}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
