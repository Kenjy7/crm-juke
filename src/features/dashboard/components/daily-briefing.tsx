import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Info,
  Receipt,
  Snail,
  TrendingDown,
} from "lucide-react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Briefing, BriefingItem } from "@/features/dashboard/briefing";
import { cn } from "@/lib/utils";

const KIND_ICON: Record<BriefingItem["kind"], typeof Info> = {
  task_overdue: AlertTriangle,
  task_today: CalendarClock,
  deal_stale: Snail,
  deal_close_overdue: TrendingDown,
  quote_no_response: CalendarClock,
  invoice_overdue: Receipt,
  unbilled_hours: Clock,
};

const SEVERITY_STYLES: Record<
  BriefingItem["severity"],
  { icon: string; bar: string }
> = {
  alert: {
    icon: "text-rose-600 dark:text-rose-400",
    bar: "bg-rose-500",
  },
  warn: {
    icon: "text-amber-600 dark:text-amber-400",
    bar: "bg-amber-500",
  },
  info: {
    icon: "text-muted-foreground",
    bar: "bg-zinc-300 dark:bg-zinc-700",
  },
};

export function DailyBriefing({
  briefing,
  greeting,
}: {
  briefing: Briefing;
  greeting: string;
}) {
  const { items } = briefing;

  if (items.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{greeting}</CardTitle>
          <CardDescription>Your daily briefing</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-2 py-8 text-center">
          <CheckCircle2 className="text-emerald-600 dark:text-emerald-400 size-8" />
          <p className="font-medium">All clear — nothing urgent.</p>
          <p className="text-muted-foreground text-sm">
            No overdue tasks, stale deals, or unanswered quotes.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{greeting}</CardTitle>
        <CardDescription>
          {items.length} thing{items.length === 1 ? "" : "s"} that want
          attention
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <ul className="divide-y">
          {items.map((item, i) => {
            const Icon = KIND_ICON[item.kind];
            const style = SEVERITY_STYLES[item.severity];
            const Wrapper = item.link ? Link : "div";
            const wrapperProps: { href?: string } = item.link
              ? { href: item.link }
              : {};
            return (
              <li key={i} className="relative">
                <span
                  className={cn("absolute left-0 top-0 h-full w-1", style.bar)}
                  aria-hidden
                />
                {/* @ts-expect-error — polymorphic link/div */}
                <Wrapper
                  {...wrapperProps}
                  className={cn(
                    "flex items-start gap-3 px-4 py-3 pl-5",
                    item.link && "hover:bg-muted/50 cursor-pointer transition",
                  )}
                >
                  <Icon className={cn("mt-0.5 size-4 shrink-0", style.icon)} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{item.title}</p>
                    {item.body && (
                      <p className="text-muted-foreground mt-0.5 truncate text-xs">
                        {item.body}
                      </p>
                    )}
                  </div>
                  {item.link && (
                    <ArrowRight className="text-muted-foreground mt-1 size-3.5 shrink-0" />
                  )}
                </Wrapper>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
