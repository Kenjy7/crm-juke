import { Skeleton } from "@/components/ui/skeleton";
import { listUpcomingTasks } from "@/features/dashboard/queries";
import { UpcomingTasks } from "@/features/dashboard/components/upcoming-tasks";

export async function UpcomingTasksAsync() {
  const rows = await listUpcomingTasks(8);
  return <UpcomingTasks rows={rows} />;
}

export function UpcomingTasksSkeleton() {
  return (
    <div className="bg-card ring-foreground/10 flex flex-col gap-4 rounded-xl p-5 ring-1">
      <Skeleton className="h-5 w-32" />
      <div className="space-y-2.5">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex justify-between gap-3 border-t pt-2.5 first:border-t-0 first:pt-0">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-12" />
          </div>
        ))}
      </div>
    </div>
  );
}
