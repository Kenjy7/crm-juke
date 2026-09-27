"use client";

import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteNoteAction } from "@/features/notes/actions";
import { InteractionComposer } from "@/features/notes/components/interaction-composer";
import { NOTE_KIND_META } from "@/features/notes/kind-meta";
import type { NoteKind } from "@/features/notes/schemas";
import type { Note } from "@/lib/db/schema";
import { cn } from "@/lib/utils";

const fmt = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function NoteItem({ note }: { note: Note }) {
  const [editing, setEditing] = useState(false);
  const router = useRouter();

  const del = useAction(deleteNoteAction, {
    onSuccess() {
      toast.success("Entry deleted");
      router.refresh();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const meta = NOTE_KIND_META[note.kind as NoteKind] ?? NOTE_KIND_META.note;
  const Icon = meta.icon;

  const details = [
    note.kind !== "note" ? meta.label : null,
    note.direction === "inbound"
      ? "incoming"
      : note.direction === "outbound"
        ? "outgoing"
        : null,
    note.durationMinutes != null ? `${note.durationMinutes} min` : null,
  ].filter(Boolean);

  if (editing) {
    return (
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "ring-background relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full ring-4",
            meta.className,
          )}
        >
          <Icon className="size-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <InteractionComposer
            mode="edit"
            note={note}
            onDone={() => setEditing(false)}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-3">
      <span
        className={cn(
          "ring-background relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full ring-4",
          meta.className,
        )}
      >
        <Icon className="size-3.5" />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="whitespace-pre-wrap text-sm">{note.content}</p>
        <div className="text-muted-foreground mt-1 flex items-center justify-between gap-2 text-xs">
          <span>
            {fmt.format(note.occurredAt)}
            {details.length > 0 && ` · ${details.join(" · ")}`}
          </span>
          <span className="flex gap-1">
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => setEditing(true)}
            >
              Edit
            </Button>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              disabled={del.isExecuting}
              onClick={() => {
                if (confirm("Delete this entry?")) del.execute({ id: note.id });
              }}
            >
              Delete
            </Button>
          </span>
        </div>
      </div>
    </div>
  );
}
