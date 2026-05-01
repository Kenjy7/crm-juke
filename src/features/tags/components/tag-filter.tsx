"use client";

import { Tag as TagIcon, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { tagColorClasses } from "@/features/tags/colors";
import type { Tag } from "@/lib/db/schema";
import { cn } from "@/lib/utils";

// Renders a row of tag chips above a list page. Clicking a chip toggles it
// in the URL ?tags=... param.
export function TagFilter({
  tags,
  selectedIds,
}: {
  tags: Pick<Tag, "id" | "name" | "color">[];
  selectedIds: string[];
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();

  if (tags.length === 0) return null;

  function hrefFor(tagId: string | null): string {
    const params = new URLSearchParams(searchParams.toString());
    if (tagId === null) {
      params.delete("tags");
    } else {
      const current = new Set(
        (params.get("tags") ?? "").split(",").filter(Boolean),
      );
      if (current.has(tagId)) current.delete(tagId);
      else current.add(tagId);
      if (current.size === 0) params.delete("tags");
      else params.set("tags", [...current].join(","));
    }
    const qs = params.toString();
    return qs ? `${pathname}?${qs}` : pathname;
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-muted-foreground inline-flex items-center gap-1 pr-1 text-xs font-medium">
        <TagIcon className="size-3.5" />
        Filter:
      </span>
      {tags.map((t) => {
        const active = selectedIds.includes(t.id);
        const c = tagColorClasses(t.color);
        return (
          <Link
            key={t.id}
            href={hrefFor(t.id)}
            scroll={false}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium transition",
              active
                ? cn(c.bg, c.text, "ring-1", c.ring)
                : "bg-muted/50 text-muted-foreground hover:bg-muted",
            )}
          >
            <span className={cn("size-1.5 rounded-full", c.dot)} />
            {t.name}
          </Link>
        );
      })}
      {selectedIds.length > 0 && (
        <Link
          href={hrefFor(null)}
          scroll={false}
          className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium"
        >
          <X className="size-3" />
          Clear
        </Link>
      )}
    </div>
  );
}
