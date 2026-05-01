import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Reusable empty state for "nothing here yet" rows on list pages,
// dashboards, and detail panels.
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-lg border border-dashed py-16 text-center",
        className,
      )}
    >
      <div className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-full">
        <Icon className="size-5" />
      </div>
      <div className="space-y-1">
        <h2 className="font-medium">{title}</h2>
        {description && (
          <p className="text-muted-foreground mx-auto max-w-md text-sm">
            {description}
          </p>
        )}
      </div>
      {action}
    </div>
  );
}

// Compact variant — fits inside cards / smaller sections.
export function EmptyStateInline({
  title,
  description,
  className,
}: {
  title: string;
  description?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "text-muted-foreground rounded-lg border border-dashed px-4 py-10 text-center text-sm",
        className,
      )}
    >
      <p className="text-foreground font-medium">{title}</p>
      {description && <p className="mt-1">{description}</p>}
    </div>
  );
}
