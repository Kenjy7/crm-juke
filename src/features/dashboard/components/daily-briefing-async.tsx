import { Skeleton } from "@/components/ui/skeleton";
import { getDailyBriefing } from "@/features/dashboard/briefing";
import { DailyBriefing } from "@/features/dashboard/components/daily-briefing";

function greetingFor(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

export async function DailyBriefingAsync() {
  const briefing = await getDailyBriefing();
  return <DailyBriefing briefing={briefing} greeting={greetingFor()} />;
}

export function DailyBriefingSkeleton() {
  return (
    <div className="bg-card ring-foreground/10 flex flex-col gap-4 rounded-xl p-5 ring-1">
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-6 w-44" />
        <Skeleton className="h-4 w-16" />
      </div>
      <div className="space-y-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="border-border/60 flex items-start gap-3 border-t py-2 first:border-t-0 first:pt-0">
            <Skeleton className="size-2 mt-1.5 rounded-full" />
            <div className="flex-1 space-y-1.5">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
