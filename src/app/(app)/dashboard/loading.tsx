import { DailyBriefingSkeleton } from "@/features/dashboard/components/daily-briefing-async";
import { RecentActivitySkeleton } from "@/features/dashboard/components/recent-activity-async";
import { StatsCardsSkeleton } from "@/features/dashboard/components/stats-cards-async";
import { UpcomingTasksSkeleton } from "@/features/dashboard/components/upcoming-tasks-async";
import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="flex flex-col gap-8">
      <div className="space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-9 w-44" />
      </div>
      <StatsCardsSkeleton />
      <div className="grid gap-4 lg:grid-cols-2">
        <DailyBriefingSkeleton />
        <UpcomingTasksSkeleton />
      </div>
      <RecentActivitySkeleton />
    </div>
  );
}
