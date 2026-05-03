import { Suspense } from "react";
import {
  DailyBriefingAsync,
  DailyBriefingSkeleton,
} from "@/features/dashboard/components/daily-briefing-async";
import { DashboardCustomizer } from "@/features/dashboard/components/dashboard-customizer";
import {
  RecentActivityAsync,
  RecentActivitySkeleton,
} from "@/features/dashboard/components/recent-activity-async";
import {
  StatsCardsAsync,
  StatsCardsSkeleton,
} from "@/features/dashboard/components/stats-cards-async";
import {
  UpcomingTasksAsync,
  UpcomingTasksSkeleton,
} from "@/features/dashboard/components/upcoming-tasks-async";
import { requireWorkspace } from "@/lib/auth";

// The dashboard's header renders synchronously from cheap data; every
// widget below it streams in independently so a slow query (the briefing
// fans out into 7 SQL hits) never blocks the rest of the page.

export default async function DashboardPage() {
  const { workspaceName } = await requireWorkspace();

  return (
    <div className="flex flex-col gap-8">
      <div className="space-y-1">
        <p className="text-muted-foreground text-xs font-medium uppercase tracking-wider">
          {workspaceName}
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
      </div>
      <DashboardCustomizer
        widgets={{
          stats: (
            <Suspense fallback={<StatsCardsSkeleton />}>
              <StatsCardsAsync />
            </Suspense>
          ),
          briefing: (
            <Suspense fallback={<DailyBriefingSkeleton />}>
              <DailyBriefingAsync />
            </Suspense>
          ),
          tasks: (
            <Suspense fallback={<UpcomingTasksSkeleton />}>
              <UpcomingTasksAsync />
            </Suspense>
          ),
          activity: (
            <Suspense fallback={<RecentActivitySkeleton />}>
              <RecentActivityAsync />
            </Suspense>
          ),
        }}
      />
    </div>
  );
}
