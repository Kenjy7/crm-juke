import type { CalendarColor } from "./schemas";

// Tailwind classes per calendar color. Kept in one place so badges, dots,
// and event chips on /calendar all stay in sync.
export const CALENDAR_COLOR_CLASSES: Record<
  CalendarColor,
  { dot: string; chip: string; ring: string }
> = {
  blue: {
    dot: "bg-blue-500",
    chip: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/30",
    ring: "ring-blue-500/30",
  },
  violet: {
    dot: "bg-violet-500",
    chip: "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/30",
    ring: "ring-violet-500/30",
  },
  emerald: {
    dot: "bg-emerald-500",
    chip: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
    ring: "ring-emerald-500/30",
  },
  amber: {
    dot: "bg-amber-500",
    chip: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30",
    ring: "ring-amber-500/30",
  },
  rose: {
    dot: "bg-rose-500",
    chip: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30",
    ring: "ring-rose-500/30",
  },
  cyan: {
    dot: "bg-cyan-500",
    chip: "bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/30",
    ring: "ring-cyan-500/30",
  },
  fuchsia: {
    dot: "bg-fuchsia-500",
    chip: "bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300 border-fuchsia-500/30",
    ring: "ring-fuchsia-500/30",
  },
  zinc: {
    dot: "bg-zinc-500",
    chip: "bg-zinc-500/10 text-zinc-700 dark:text-zinc-300 border-zinc-500/30",
    ring: "ring-zinc-500/30",
  },
};
