import { cn } from "@/lib/utils";

const TONES: Record<number, string> = {
  1: "bg-muted text-muted-foreground",
  2: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  3: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  4: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  5: "bg-emerald-600/20 text-emerald-800 dark:text-emerald-300",
};

export function ScoreBadge({ score, className }: { score: number | null; className?: string }) {
  if (score === null) return <span className="text-muted-foreground text-xs">—</span>;
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
        TONES[score] ?? TONES[1],
        className,
      )}
      title="AI fit score, 1 to 5"
    >
      {score}/5
    </span>
  );
}
