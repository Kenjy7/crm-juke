import { Skeleton } from "@/components/ui/skeleton";
import { listRecentActivity } from "@/features/dashboard/queries";
import { RecentActivity } from "@/features/dashboard/components/recent-activity";

export async function RecentActivityAsync() {
  const rows = await listRecentActivity(15);
  return <RecentActivity rows={rows} />;
}

export function RecentActivitySkeleton() {
  return (
    <div className="bg-card ring-foreground/10 flex flex-col gap-4 rounded-xl p-5 ring-1">
      <Skeleton className="h-5 w-32" />
      <div className="space-y-2.5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-start gap-3 border-t pt-2.5 first:border-t-0 first:pt-0">
            <Skeleton className="size-2 mt-1.5 rounded-full" />
            <div className="flex-1 space-y-1">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
