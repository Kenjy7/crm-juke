import {
  MAILS_PER_SEQUENCE,
  NEXT_ACTION_LABELS,
  SEQUENCE_STATUS_LABELS,
  type NextActionType,
  type SequenceStatus,
} from "@/features/outreach/schemas";
import { cn } from "@/lib/utils";

const TONES: Record<SequenceStatus, string> = {
  not_started: "bg-muted text-muted-foreground",
  active: "bg-sky-500/15 text-sky-700 dark:text-sky-400",
  paused: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
  answered: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
  completed: "bg-muted text-muted-foreground",
  stopped: "bg-zinc-500/15 text-zinc-700 dark:text-zinc-300",
};

const dayFormatter = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short" });

export type SequenceBadgeData = {
  sequenceStatus: SequenceStatus;
  mailsSent: number;
  nextActionAt: Date | null;
  nextActionType: NextActionType | null;
};

/** "2/3 · next 8 Oct": mails sent in the sequence and the next step. */
export function SequenceBadge({ summary, className }: { summary: SequenceBadgeData; className?: string }) {
  const { sequenceStatus, mailsSent, nextActionAt, nextActionType } = summary;
  const next = nextActionAt && nextActionType ? `next ${dayFormatter.format(nextActionAt)}` : null;
  const label =
    sequenceStatus === "active" || sequenceStatus === "not_started"
      ? null
      : SEQUENCE_STATUS_LABELS[sequenceStatus].toLowerCase();
  const title = [
    `${mailsSent} of ${MAILS_PER_SEQUENCE} mails sent`,
    SEQUENCE_STATUS_LABELS[sequenceStatus],
    nextActionAt && nextActionType
      ? `Next: ${NEXT_ACTION_LABELS[nextActionType]} on ${nextActionAt.toLocaleDateString("en-GB")}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap tabular-nums",
        TONES[sequenceStatus],
        className,
      )}
      title={title}
    >
      {[`${mailsSent}/${MAILS_PER_SEQUENCE}`, next, label].filter(Boolean).join(" · ")}
    </span>
  );
}
