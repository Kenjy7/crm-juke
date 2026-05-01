import { tagColorClasses } from "@/features/tags/colors";
import { cn } from "@/lib/utils";

export function TagBadge({
  name,
  color,
  size = "sm",
}: {
  name: string;
  color: string;
  size?: "sm" | "xs";
}) {
  const c = tagColorClasses(color);
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md font-medium whitespace-nowrap",
        c.bg,
        c.text,
        size === "xs"
          ? "px-1.5 py-0.5 text-[10px]"
          : "px-2 py-0.5 text-xs",
      )}
    >
      <span
        className={cn(
          "rounded-full",
          c.dot,
          size === "xs" ? "size-1" : "size-1.5",
        )}
      />
      {name}
    </span>
  );
}

export function TagList({
  items,
  size = "sm",
  max,
}: {
  items: { id: string; name: string; color: string }[];
  size?: "sm" | "xs";
  max?: number;
}) {
  if (items.length === 0) return null;
  const shown = max ? items.slice(0, max) : items;
  const overflow = max ? Math.max(0, items.length - max) : 0;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {shown.map((t) => (
        <TagBadge key={t.id} name={t.name} color={t.color} size={size} />
      ))}
      {overflow > 0 && (
        <span className="text-muted-foreground text-[10px] font-medium">
          +{overflow}
        </span>
      )}
    </span>
  );
}
