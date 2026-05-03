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
        "from-muted/40 to-background relative flex flex-col items-center gap-4 overflow-hidden rounded-xl border border-dashed bg-gradient-to-b px-4 py-16 text-center sm:py-20",
        className,
      )}
    >
      <div className="from-primary/10 to-primary/5 ring-primary/10 flex size-14 items-center justify-center rounded-2xl bg-gradient-to-br ring-1">
        <Icon className="text-primary size-6" />
      </div>
      <div className="space-y-1">
        <h2 className="text-base font-semibold">{title}</h2>
        {description && (
          <p className="text-muted-foreground mx-auto max-w-md text-sm leading-relaxed">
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
