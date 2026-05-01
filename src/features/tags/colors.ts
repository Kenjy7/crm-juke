// Curated palette — used everywhere in the app for tag/label color choice.
// Keeping it small (8 colors) avoids "every tag is a different color" chaos.

export const TAG_COLORS = [
  "zinc",
  "rose",
  "amber",
  "emerald",
  "sky",
  "violet",
  "pink",
  "indigo",
] as const;

export type TagColor = (typeof TAG_COLORS)[number];

export function isTagColor(v: string): v is TagColor {
  return (TAG_COLORS as readonly string[]).includes(v);
}

// Tailwind class triplets per color — kept verbose so the JIT compiler
// can statically discover every class.
export const TAG_COLOR_CLASSES: Record<
  TagColor,
  { bg: string; text: string; dot: string; ring: string }
> = {
  zinc: {
    bg: "bg-zinc-100 dark:bg-zinc-900/40",
    text: "text-zinc-700 dark:text-zinc-300",
    dot: "bg-zinc-500",
    ring: "ring-zinc-400/50",
  },
  rose: {
    bg: "bg-rose-100 dark:bg-rose-950/40",
    text: "text-rose-700 dark:text-rose-300",
    dot: "bg-rose-500",
    ring: "ring-rose-400/50",
  },
  amber: {
    bg: "bg-amber-100 dark:bg-amber-950/40",
    text: "text-amber-800 dark:text-amber-300",
    dot: "bg-amber-500",
    ring: "ring-amber-400/50",
  },
  emerald: {
    bg: "bg-emerald-100 dark:bg-emerald-950/40",
    text: "text-emerald-800 dark:text-emerald-300",
    dot: "bg-emerald-500",
    ring: "ring-emerald-400/50",
  },
  sky: {
    bg: "bg-sky-100 dark:bg-sky-950/40",
    text: "text-sky-800 dark:text-sky-300",
    dot: "bg-sky-500",
    ring: "ring-sky-400/50",
  },
  violet: {
    bg: "bg-violet-100 dark:bg-violet-950/40",
    text: "text-violet-800 dark:text-violet-300",
    dot: "bg-violet-500",
    ring: "ring-violet-400/50",
  },
  pink: {
    bg: "bg-pink-100 dark:bg-pink-950/40",
    text: "text-pink-800 dark:text-pink-300",
    dot: "bg-pink-500",
    ring: "ring-pink-400/50",
  },
  indigo: {
    bg: "bg-indigo-100 dark:bg-indigo-950/40",
    text: "text-indigo-800 dark:text-indigo-300",
    dot: "bg-indigo-500",
    ring: "ring-indigo-400/50",
  },
};

export function tagColorClasses(color: string): {
  bg: string;
  text: string;
  dot: string;
  ring: string;
} {
  return TAG_COLOR_CLASSES[isTagColor(color) ? color : "zinc"];
}
