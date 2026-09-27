import { Skeleton } from "@/components/ui/skeleton";
import { StatsCards } from "@/features/dashboard/components/stats-cards";
import { getDashboardStats } from "@/features/dashboard/queries";

export async function StatsCardsAsync() {
  const stats = await getDashboardStats();
  return (
    <StatsCards
      openDealCount={stats.openDealCount}
      pipelineValueCents={stats.pipelineValueCents}
      wonThisMonthCents={stats.wonThisMonthCents}
      tasksDueCount={stats.tasksDueCount}
      newLeadCount={stats.newLeadCount}
    />
  );
}

export function StatsCardsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="bg-card ring-foreground/10 flex flex-col gap-3 rounded-xl p-4 ring-1"
        >
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-3 w-20" />
        </div>
      ))}
    </div>
  );
}
