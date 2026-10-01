import { Lightbulb, Sparkles } from "lucide-react";
import type { ProspectLearning } from "@/features/prospects/queries";
import {
  DISMISS_REASON_LABELS,
  type DismissReason,
} from "@/features/prospects/schemas";

const MIN_TO_SHOW = 3;

/** What the finder picked up from your reviews, and what to change. */
export function LearningPanel({ learning }: { learning: ProspectLearning }) {
  if (learning.reviewed < MIN_TO_SHOW) return null;

  const reasons = (
    Object.entries(learning.reasonCounts) as [DismissReason, number][]
  ).sort((a, b) => b[1] - a[1]);
  const totalReasons = reasons.reduce((sum, [, n]) => sum + n, 0);

  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-medium">
          <Sparkles className="text-muted-foreground size-4" />
          What the finder learned
        </h2>
        <p className="text-muted-foreground text-xs">
          From {learning.reviewed} reviewed{" "}
          {learning.reviewed === 1 ? "prospect" : "prospects"}
          {learning.ready
            ? " · new prospects are ranked by fit"
            : " · ranking starts after a few more reviews"}
        </p>
      </div>

      {totalReasons > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-muted-foreground text-xs">Why you skip prospects</p>
          <ul className="flex flex-col gap-1">
            {reasons.slice(0, 5).map(([reason, n]) => (
              <li key={reason} className="flex items-center gap-2 text-xs">
                <span className="w-44 shrink-0 truncate">
                  {DISMISS_REASON_LABELS[reason]}
                </span>
                <span className="bg-muted h-1.5 flex-1 overflow-hidden rounded-full">
                  <span
                    className="bg-foreground/60 block h-full rounded-full"
                    style={{ width: `${(n / totalReasons) * 100}%` }}
                  />
                </span>
                <span className="text-muted-foreground w-8 text-right tabular-nums">
                  {n}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {learning.suggestions.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {learning.suggestions.map((s) => (
            <li key={s.text} className="flex items-start gap-2 text-sm">
              <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-500" />
              <span>{s.text}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
