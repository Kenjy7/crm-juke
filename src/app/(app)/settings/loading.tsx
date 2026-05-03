import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-7 w-32" />
      <div className="bg-card ring-foreground/10 space-y-3 rounded-xl p-6 ring-1">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-full max-w-md" />
        <Skeleton className="h-4 w-3/4 max-w-md" />
        <Skeleton className="h-9 w-32" />
      </div>
    </div>
  );
}
