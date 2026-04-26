"use client";

import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function BulkActionBar({
  count,
  onClear,
  children,
}: {
  count: number;
  onClear: () => void;
  children: React.ReactNode;
}) {
  if (count === 0) return null;
  return (
    <div className="bg-background pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-4">
      <div className="bg-popover ring-foreground/10 pointer-events-auto flex flex-wrap items-center gap-3 rounded-full border px-4 py-2 shadow-lg ring-1">
        <span className="text-sm font-medium">
          {count} selected
        </span>
        <span className="bg-border h-4 w-px" aria-hidden />
        {children}
        <span className="bg-border h-4 w-px" aria-hidden />
        <Button
          variant="ghost"
          size="sm"
          onClick={onClear}
          className="size-7 rounded-full p-0"
          aria-label="Clear selection"
        >
          <X className="size-4" />
        </Button>
      </div>
    </div>
  );
}
