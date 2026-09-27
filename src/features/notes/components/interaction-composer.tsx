"use client";

import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { createNoteAction, updateNoteAction } from "@/features/notes/actions";
import { NOTE_KIND_META, toDateTimeLocal } from "@/features/notes/kind-meta";
import {
  type InteractionDirection,
  KINDS_WITH_DIRECTION,
  KINDS_WITH_DURATION,
  type NoteKind,
  NOTE_KINDS,
  type NoteRelatedType,
} from "@/features/notes/schemas";
import type { Note } from "@/lib/db/schema";
import { cn } from "@/lib/utils";

const PLACEHOLDER: Record<NoteKind, string> = {
  note: "Write a note",
  call: "What was discussed on the call?",
  whatsapp: "What was exchanged over WhatsApp?",
  sms: "What was exchanged over SMS?",
  meeting: "Meeting report — who attended, what was agreed?",
};

type Props =
  | {
      mode: "create";
      relatedType: NoteRelatedType;
      relatedId: string;
      note?: never;
      onDone?: () => void;
    }
  | {
      mode: "edit";
      note: Note;
      relatedType?: never;
      relatedId?: never;
      onDone?: () => void;
    };

export function InteractionComposer(props: Props) {
  const { mode, onDone } = props;
  const existing = props.mode === "edit" ? props.note : undefined;

  const [kind, setKind] = useState<NoteKind>(
    (existing?.kind as NoteKind) ?? "note",
  );
  const [content, setContent] = useState(existing?.content ?? "");
  const [direction, setDirection] = useState<InteractionDirection | null>(
    (existing?.direction as InteractionDirection | null) ?? "outbound",
  );
  const [occurredAt, setOccurredAt] = useState(
    toDateTimeLocal(existing?.occurredAt ?? new Date()),
  );
  const [duration, setDuration] = useState(
    existing?.durationMinutes != null ? String(existing.durationMinutes) : "",
  );

  const router = useRouter();

  const reset = () => {
    setContent("");
    setDuration("");
    setOccurredAt(toDateTimeLocal(new Date()));
  };

  const create = useAction(createNoteAction, {
    onSuccess() {
      reset();
      toast.success(`${NOTE_KIND_META[kind].label} logged`);
      onDone?.();
      router.refresh();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateNoteAction, {
    onSuccess() {
      toast.success("Entry updated");
      onDone?.();
      router.refresh();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;
  const showDirection = KINDS_WITH_DIRECTION.includes(kind);
  const showDuration = KINDS_WITH_DURATION.includes(kind);
  const showWhen = kind !== "note" || mode === "edit";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return;

    const shared = {
      content,
      kind,
      direction: showDirection ? direction : null,
      occurredAt: new Date(occurredAt),
      durationMinutes:
        showDuration && duration.trim() !== "" ? Number(duration) : null,
    };

    if (props.mode === "edit") {
      update.execute({ ...shared, id: props.note.id });
    } else {
      create.execute({
        ...shared,
        relatedType: props.relatedType,
        relatedId: props.relatedId,
      });
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex flex-wrap gap-1">
        {NOTE_KINDS.map((k) => {
          const meta = NOTE_KIND_META[k];
          const Icon = meta.icon;
          const active = k === kind;
          return (
            <Button
              key={k}
              type="button"
              size="sm"
              variant={active ? "secondary" : "ghost"}
              className={cn(active && meta.className)}
              onClick={() => setKind(k)}
            >
              <Icon className="size-4" />
              {meta.label}
            </Button>
          );
        })}
      </div>

      <Textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={3}
        placeholder={PLACEHOLDER[kind]}
      />

      {(showWhen || showDirection || showDuration) && (
        <div className="flex flex-wrap items-center gap-2">
          {showWhen && (
            <label className="text-muted-foreground flex items-center gap-2 text-xs">
              When
              <Input
                type="datetime-local"
                value={occurredAt}
                onChange={(e) => setOccurredAt(e.target.value)}
                className="h-8 w-auto"
              />
            </label>
          )}
          {showDirection && (
            <div className="flex items-center gap-1">
              {(["inbound", "outbound"] as const).map((d) => (
                <Button
                  key={d}
                  type="button"
                  size="sm"
                  variant={direction === d ? "secondary" : "ghost"}
                  onClick={() => setDirection(d)}
                >
                  {d === "inbound" ? "Incoming" : "Outgoing"}
                </Button>
              ))}
            </div>
          )}
          {showDuration && (
            <label className="text-muted-foreground flex items-center gap-2 text-xs">
              Minutes
              <Input
                type="number"
                min={0}
                max={1440}
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                className="h-8 w-20"
                placeholder="15"
              />
            </label>
          )}
        </div>
      )}

      <div className="flex justify-end gap-2">
        {mode === "edit" && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onDone}
            disabled={isPending}
          >
            Cancel
          </Button>
        )}
        <Button type="submit" size="sm" disabled={isPending || !content.trim()}>
          {isPending
            ? "Saving…"
            : mode === "edit"
              ? "Save"
              : kind === "note"
                ? "Add note"
                : `Log ${NOTE_KIND_META[kind].label.toLowerCase()}`}
        </Button>
      </div>
    </form>
  );
}
