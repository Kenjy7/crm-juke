"use client";

import { Search } from "lucide-react";
import { useSyncExternalStore } from "react";
import { useCommandPalette } from "@/features/command-palette/command-palette";

const noopSubscribe = () => () => {};

export function SearchTrigger() {
  const { open } = useCommandPalette();
  // The platform never changes; the server snapshot shows "Ctrl".
  const isMac = useSyncExternalStore(
    noopSubscribe,
    () => /Mac|iPod|iPhone|iPad/.test(navigator.platform),
    () => false,
  );

  return (
    <button
      type="button"
      onClick={open}
      className="text-muted-foreground hover:text-foreground hover:bg-muted/60 inline-flex h-8 items-center gap-2 rounded-md border border-dashed px-2.5 text-sm transition-colors"
    >
      <Search className="size-3.5" />
      <span>Search…</span>
      <kbd className="bg-muted ml-2 hidden h-5 items-center gap-0.5 rounded px-1.5 font-mono text-[10px] sm:inline-flex">
        <span>{isMac ? "⌘" : "Ctrl"}</span>
        <span>K</span>
      </kbd>
    </button>
  );
}
