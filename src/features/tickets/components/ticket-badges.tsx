import {
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_LABELS,
  type TicketPriority,
  type TicketStatus,
} from "@/features/tickets/schemas";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<
  TicketStatus,
  { dot: string; text: string; bg: string }
> = {
  open: {
    dot: "bg-blue-500",
    text: "text-blue-700 dark:text-blue-300",
    bg: "bg-blue-50 dark:bg-blue-950/40",
  },
  pending: {
    dot: "bg-amber-500",
    text: "text-amber-700 dark:text-amber-300",
    bg: "bg-amber-50 dark:bg-amber-950/40",
  },
  resolved: {
    dot: "bg-emerald-500",
    text: "text-emerald-700 dark:text-emerald-300",
    bg: "bg-emerald-50 dark:bg-emerald-950/40",
  },
  closed: {
    dot: "bg-zinc-400",
    text: "text-zinc-700 dark:text-zinc-300",
    bg: "bg-zinc-100 dark:bg-zinc-900/40",
  },
};

export function TicketStatusBadge({ status }: { status: TicketStatus }) {
  const s = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium",
        s.bg,
        s.text,
      )}
    >
      <span className={cn("size-1.5 rounded-full", s.dot)} />
      {TICKET_STATUS_LABELS[status]}
    </span>
  );
}

// Normal is the default and says nothing useful, so it renders as quiet
// text — only the exceptions should catch the eye in a long list.
const PRIORITY_STYLES: Record<TicketPriority, string> = {
  low: "text-muted-foreground",
  normal: "text-muted-foreground",
  high: "text-amber-700 dark:text-amber-400 font-medium",
  urgent: "text-rose-700 dark:text-rose-400 font-semibold",
};

export function TicketPriorityBadge({
  priority,
}: {
  priority: TicketPriority;
}) {
  return (
    <span className={cn("text-xs", PRIORITY_STYLES[priority])}>
      {TICKET_PRIORITY_LABELS[priority]}
    </span>
  );
}
