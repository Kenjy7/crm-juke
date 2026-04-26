import {
  Banknote,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  FileText,
  TrendingUp,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { AnalyticsHeadline } from "@/features/analytics/queries";
import { formatCents } from "@/lib/format";

export function HeadlineCards({
  headline,
  currency,
}: {
  headline: AnalyticsHeadline;
  currency: string;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Stat
        icon={<TrendingUp className="size-4" />}
        label="Open pipeline"
        value={formatCents(headline.openPipelineCents, currency)}
        sub={`${headline.totalDealsOpen} ${headline.totalDealsOpen === 1 ? "deal" : "deals"}`}
      />
      <Stat
        icon={<Banknote className="size-4" />}
        label="Won this year"
        value={formatCents(headline.wonYtdCents, currency)}
        sub={`${headline.totalDealsWonYtd} ${headline.totalDealsWonYtd === 1 ? "deal" : "deals"}`}
      />
      <Stat
        icon={<Briefcase className="size-4" />}
        label="Avg deal size (won)"
        value={formatCents(headline.averageDealCents, currency)}
        sub={
          headline.averageDaysToClose !== null
            ? `~${headline.averageDaysToClose} days to close`
            : "Not enough data"
        }
      />
      <Stat
        icon={<CheckCircle2 className="size-4" />}
        label="Win rate"
        value={`${headline.winRatePct}%`}
        sub={`Quote acceptance: ${headline.quoteAcceptanceRatePct}%`}
      />
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-muted-foreground text-xs font-medium uppercase tracking-wide">
          {label}
        </CardTitle>
        <div className="text-muted-foreground">{icon}</div>
      </CardHeader>
      <CardContent>
        <div className="font-mono text-2xl font-semibold tabular-nums">
          {value}
        </div>
        <p className="text-muted-foreground mt-1 text-xs">{sub}</p>
      </CardContent>
    </Card>
  );
}

// Re-export icons referenced indirectly; consumers may want them.
export { CalendarClock, FileText };
