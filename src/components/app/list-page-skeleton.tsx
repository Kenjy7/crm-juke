import { Skeleton } from "@/components/ui/skeleton";

// Drop into a loading.tsx for any list-style route. Mirrors the visual
// rhythm of `<PageHeader>` + filter tabs + a table — without showing
// fake data — so the layout doesn't jump when the real content streams in.
export function ListPageSkeleton({
  withFilters = true,
  rows = 6,
}: {
  withFilters?: boolean;
  rows?: number;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Skeleton className="h-8 w-48 sm:h-9" />
          <Skeleton className="h-4 w-72" />
        </div>
        <Skeleton className="h-9 w-28" />
      </div>

      {withFilters && (
        <div className="flex gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-7 w-20" />
          ))}
        </div>
      )}

      <div className="rounded-lg border">
        <div className="bg-muted/40 border-b px-4 py-3">
          <Skeleton className="h-4 w-24" />
        </div>
        <div className="divide-border/60 divide-y">
          {Array.from({ length: rows }).map((_, i) => (
            <div
              key={i}
              className="grid grid-cols-[1fr_1fr_8rem] items-center gap-4 px-4 py-3"
            >
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-16 justify-self-end" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function DetailPageSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Skeleton className="h-7 w-28" />
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-2">
            <Skeleton className="h-9 w-64" />
            <Skeleton className="h-4 w-48" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-9 w-20" />
            <Skeleton className="h-9 w-24" />
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="bg-card ring-foreground/10 flex flex-col gap-3 rounded-xl p-4 ring-1"
          >
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
          </div>
        ))}
      </div>
    </div>
  );
}
