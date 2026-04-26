import Link from "next/link";
import { cn } from "@/lib/utils";

export type FilterTab = {
  value: string | null;
  label: string;
  href: string;
  count?: number;
};

export function FilterTabs({
  items,
  active,
}: {
  items: FilterTab[];
  active: string | null;
}) {
  return (
    <div className="flex flex-wrap gap-1">
      {items.map((item) => {
        const isActive = item.value === active;
        return (
          <Link
            key={item.label}
            href={item.href}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-sm font-medium transition-colors",
              isActive
                ? "bg-secondary text-secondary-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-muted",
            )}
          >
            {item.label}
            {typeof item.count === "number" && (
              <span
                className={cn(
                  "rounded text-xs tabular-nums",
                  isActive
                    ? "text-muted-foreground"
                    : "text-muted-foreground/70",
                )}
              >
                {item.count}
              </span>
            )}
          </Link>
        );
      })}
    </div>
  );
}
