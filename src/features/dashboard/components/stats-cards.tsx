import {
  Briefcase,
  CheckSquare,
  TrendingUp,
  Trophy,
  UserPlus,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCents } from "@/lib/format";

export function StatsCards({
  openDealCount,
  pipelineValueCents,
  wonThisMonthCents,
  tasksDueCount,
  newLeadCount,
}: {
  openDealCount: number;
  pipelineValueCents: bigint;
  wonThisMonthCents: bigint;
  tasksDueCount: number;
  newLeadCount: number;
}) {
  const items = [
    {
      label: "Open deals",
      value: openDealCount.toString(),
      icon: Briefcase,
    },
    {
      label: "Pipeline value",
      value: formatCents(pipelineValueCents),
      icon: TrendingUp,
    },
    {
      label: "Won this month",
      value: formatCents(wonThisMonthCents),
      icon: Trophy,
    },
    {
      label: "Tasks due this week",
      value: tasksDueCount.toString(),
      icon: CheckSquare,
    },
    {
      label: "New leads",
      value: newLeadCount.toString(),
      icon: UserPlus,
    },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
      {items.map(({ label, value, icon: Icon }) => (
        <Card
          key={label}
          className="transition-shadow hover:ring-foreground/20"
        >
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-muted-foreground text-xs font-medium uppercase tracking-wider sm:text-sm sm:font-normal sm:normal-case sm:tracking-normal">
              {label}
            </CardTitle>
            <span className="bg-primary/10 text-primary flex size-7 items-center justify-center rounded-md">
              <Icon className="size-3.5" />
            </span>
          </CardHeader>
          <CardContent>
            <div className="font-mono text-xl font-semibold tabular-nums tracking-tight sm:text-2xl lg:text-3xl">
              {value}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
