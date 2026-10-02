"use client";

import { Check, Loader2, X } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { assignUnmatchedAction, dismissUnmatchedAction } from "@/features/outreach/actions";
import { domainOf } from "@/features/outreach/send-rules";

const dateFormatter = new Intl.DateTimeFormat("nl-BE", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

type Row = {
  id: string;
  subject: string | null;
  body: string | null;
  sentAt: Date | null;
  fromEmail: string | null;
  fromName: string | null;
};
type Option = { prospectId: string; name: string; recipientEmail: string | null };

export function UnmatchedList({ rows, options }: { rows: Row[]; options: Option[] }) {
  if (rows.length === 0) {
    return <p className="text-muted-foreground text-sm">Nothing to assign. Every answer found its lead.</p>;
  }
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <UnmatchedItem key={r.id} row={r} options={options} />
      ))}
    </ul>
  );
}

function UnmatchedItem({ row, options }: { row: Row; options: Option[] }) {
  // Same-domain outreach first: the likeliest owner.
  const domain = row.fromEmail ? domainOf(row.fromEmail) : "";
  const sorted = [...options].sort(
    (a, b) =>
      Number(Boolean(b.recipientEmail && domainOf(b.recipientEmail) === domain)) -
      Number(Boolean(a.recipientEmail && domainOf(a.recipientEmail) === domain)),
  );
  const [prospectId, setProspectId] = useState(sorted[0]?.prospectId ?? "");

  const onError = ({ error }: { error: { serverError?: string } }) =>
    toast.error(error.serverError ?? "Something went wrong. Please try again.");
  const assign = useAction(assignUnmatchedAction, {
    onSuccess: () => toast.success("Assigned; the sequence is paused"),
    onError,
  });
  const dismiss = useAction(dismissUnmatchedAction, { onError });
  const busy = assign.isExecuting || dismiss.isExecuting;

  return (
    <li className="flex flex-col gap-2 rounded-lg border p-3 text-sm">
      <header className="text-muted-foreground flex flex-wrap items-center gap-x-2 text-xs">
        <span className="text-foreground font-medium">{row.fromName ?? row.fromEmail}</span>
        {row.fromName && <span>{row.fromEmail}</span>}
        {row.sentAt && <time className="ml-auto tabular-nums">{dateFormatter.format(row.sentAt)}</time>}
      </header>
      {row.subject && <span className="font-medium break-words">{row.subject}</span>}
      {row.body && (
        <p className="text-muted-foreground line-clamp-6 break-words whitespace-pre-wrap">{row.body}</p>
      )}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <select
          aria-label="Prospect this answer belongs to"
          className="border-input bg-background h-8 max-w-full min-w-0 flex-1 rounded-md border px-2 text-sm sm:max-w-sm"
          value={prospectId}
          onChange={(e) => setProspectId(e.target.value)}
        >
          {sorted.map((o) => (
            <option key={o.prospectId} value={o.prospectId}>
              {o.name}
              {o.recipientEmail ? ` (${o.recipientEmail})` : ""}
            </option>
          ))}
        </select>
        <Button
          size="sm"
          disabled={busy || !prospectId}
          onClick={() => assign.execute({ messageId: row.id, prospectId })}
        >
          {assign.isExecuting ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
          Assign
        </Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={() => dismiss.execute({ id: row.id })}>
          <X className="size-4" />
          Not an answer
        </Button>
      </div>
    </li>
  );
}
