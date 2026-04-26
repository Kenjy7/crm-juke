import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { STAGE_LABELS } from "@/features/deals/components/stage-badge";
import { DEAL_STAGES, type DealStage } from "@/features/deals/schemas";
import { formatCents } from "@/lib/format";
import { cn } from "@/lib/utils";

type Row = { stage: DealStage; count: number; valueCents: bigint };

const STAGE_COLOR: Record<DealStage, string> = {
  new: "bg-zinc-400",
  qualified: "bg-blue-500",
  proposal: "bg-amber-500",
  won: "bg-emerald-500",
  lost: "bg-rose-500",
};

export function PipelineByStage({
  rows,
  currency,
}: {
  rows: Row[];
  currency: string;
}) {
  const byStage: Record<DealStage, Row> = {
    new: { stage: "new", count: 0, valueCents: 0n },
    qualified: { stage: "qualified", count: 0, valueCents: 0n },
    proposal: { stage: "proposal", count: 0, valueCents: 0n },
    won: { stage: "won", count: 0, valueCents: 0n },
    lost: { stage: "lost", count: 0, valueCents: 0n },
  };
  for (const r of rows) byStage[r.stage] = r;

  const max = Math.max(
    1,
    ...DEAL_STAGES.map((s) => Number(byStage[s].valueCents)),
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Pipeline value by stage</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {DEAL_STAGES.map((stage) => {
            const row = byStage[stage];
            const pct =
              row.valueCents === 0n
                ? 0
                : Math.max(2, (Number(row.valueCents) / max) * 100);
            return (
              <div key={stage} className="grid grid-cols-[6.5rem_1fr_auto] items-center gap-3">
                <div className="text-muted-foreground text-sm">
                  {STAGE_LABELS[stage]}
                </div>
                <div className="bg-muted h-6 w-full overflow-hidden rounded-md">
                  <div
                    className={cn("h-full rounded-md", STAGE_COLOR[stage])}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="font-mono text-right text-sm tabular-nums">
                  {formatCents(row.valueCents, currency)}
                  <span className="text-muted-foreground ml-2 text-xs">
                    ({row.count})
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
