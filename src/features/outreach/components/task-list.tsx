"use client";

import { CalendarClock, Check, Loader2, MessageSquareText, Phone, RotateCcw, SkipForward, UserSearch } from "lucide-react";
import Link from "next/link";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { completeTaskAction, skipTaskAction } from "@/features/outreach/actions";
import {
  needsOutcome,
  TASK_OUTCOME_LABELS,
  TASK_OUTCOMES,
  TASK_TYPE_LABELS,
  type TaskOutcome,
  type TaskType,
} from "@/features/outreach/task-rules";
import { cn } from "@/lib/utils";

const dateFormatter = new Intl.DateTimeFormat("nl-BE", { weekday: "short", day: "2-digit", month: "short" });

const TYPE_ICONS = {
  call: Phone,
  linkedin: MessageSquareText,
  recontact: RotateCcw,
  review: UserSearch,
} as const;

export type TaskListItem = {
  id: string;
  type: TaskType;
  dueDate: string;
  note: string | null;
  prospectId: string | null;
  name: string | null;
  phone: string | null;
  linkedinUrl: string | null;
};

export function OutreachTaskList({ tasks, today }: { tasks: TaskListItem[]; today: string }) {
  if (tasks.length === 0) {
    return <p className="text-muted-foreground text-sm">Nothing to do. Tasks appear here after the second mail of a sequence, and when the AI sorting needs you.</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {tasks.map((t) => (
        <TaskItem key={t.id} task={t} today={today} />
      ))}
    </ul>
  );
}

function TaskItem({ task, today }: { task: TaskListItem; today: string }) {
  const [outcome, setOutcome] = useState<TaskOutcome | null>(null);
  const [note, setNote] = useState("");
  const Icon = TYPE_ICONS[task.type];
  const overdue = task.dueDate < today;
  const dueToday = task.dueDate === today;

  const onError = ({ error }: { error: { serverError?: string } }) =>
    toast.error(error.serverError ?? "Something went wrong. Please try again.");
  const complete = useAction(completeTaskAction, {
    onSuccess: () => toast.success(outcome ? "Logged in the timeline" : "Done"),
    onError,
  });
  const skip = useAction(skipTaskAction, { onError });
  const busy = complete.isExecuting || skip.isExecuting;
  const askOutcome = needsOutcome(task.type);

  return (
    <li className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Icon className="text-muted-foreground size-4 shrink-0" />
        <span className="font-medium">{TASK_TYPE_LABELS[task.type]}</span>
        {task.prospectId ? (
          <Link href={`/leads/outreach/${task.prospectId}`} className="hover:underline">
            {task.name ?? "—"}
          </Link>
        ) : (
          <span>{task.name ?? "—"}</span>
        )}
        {task.type === "call" && task.phone && (
          <a href={`tel:${task.phone}`} className="text-muted-foreground hover:underline">
            {task.phone}
          </a>
        )}
        {task.type === "linkedin" && task.linkedinUrl && (
          <a href={task.linkedinUrl} target="_blank" rel="noreferrer" className="text-muted-foreground hover:underline">
            profiel
          </a>
        )}
        <span
          className={cn(
            "ml-auto inline-flex items-center gap-1 text-xs tabular-nums",
            overdue ? "font-medium text-red-700 dark:text-red-400" : dueToday ? "font-medium text-amber-700 dark:text-amber-400" : "text-muted-foreground",
          )}
        >
          <CalendarClock className="size-3.5" />
          {overdue ? "overdue · " : dueToday ? "today · " : ""}
          {dateFormatter.format(new Date(`${task.dueDate}T12:00:00`))}
        </span>
      </header>
      {task.note && <p className="text-muted-foreground break-words whitespace-pre-wrap">{task.note}</p>}

      <div className="flex flex-wrap items-center gap-2 pt-1">
        {askOutcome && (
          <div className="flex flex-wrap gap-1">
            {TASK_OUTCOMES.map((o) => (
              <Button
                key={o}
                type="button"
                size="sm"
                variant={outcome === o ? "secondary" : "ghost"}
                onClick={() => setOutcome(o)}
              >
                {TASK_OUTCOME_LABELS[o]}
              </Button>
            ))}
          </div>
        )}
        <Input
          aria-label="Note"
          value={note}
          placeholder={askOutcome ? "What did they say? (optional)" : "Note (optional)"}
          className="h-8 min-w-40 flex-1"
          onChange={(e) => setNote(e.target.value)}
        />
        <Button
          size="sm"
          disabled={busy || (askOutcome && !outcome)}
          title={askOutcome && !outcome ? "Pick how it went first" : undefined}
          onClick={() => complete.execute({ taskId: task.id, outcome: outcome ?? undefined, note: note || undefined })}
        >
          {complete.isExecuting ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          Done
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => skip.execute({ taskId: task.id, note: note || undefined })}>
          <SkipForward className="size-4" />
          Skip
        </Button>
      </div>
    </li>
  );
}
