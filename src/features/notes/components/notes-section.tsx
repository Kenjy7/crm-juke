"use client";

import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  createNoteAction,
  deleteNoteAction,
  updateNoteAction,
} from "@/features/notes/actions";
import type { NoteRelatedType } from "@/features/notes/schemas";
import type { Note } from "@/lib/db/schema";

const fmt = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function NotesSection({
  relatedType,
  relatedId,
  notes,
}: {
  relatedType: NoteRelatedType;
  relatedId: string;
  notes: Note[];
}) {
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingDraft, setEditingDraft] = useState("");

  const create = useAction(createNoteAction, {
    onSuccess() {
      setDraft("");
      toast.success("Note added");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateNoteAction, {
    onSuccess() {
      setEditingId(null);
      toast.success("Note updated");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const del = useAction(deleteNoteAction, {
    onSuccess() {
      toast.success("Note deleted");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          Notes {notes.length > 0 && (
            <span className="text-muted-foreground text-xs font-normal">
              ({notes.length})
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.trim()) return;
            create.execute({
              relatedType,
              relatedId,
              content: draft,
            });
          }}
          className="space-y-2"
        >
          <Textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
            placeholder="Write a note"
          />
          <div className="flex justify-end">
            <Button
              type="submit"
              size="sm"
              disabled={create.isExecuting || !draft.trim()}
            >
              {create.isExecuting ? "Saving…" : "Add note"}
            </Button>
          </div>
        </form>

        {notes.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No notes yet.
          </p>
        ) : (
          <ul className="divide-y">
            {notes.map((n) => {
              const isEditing = editingId === n.id;
              return (
                <li key={n.id} className="space-y-2 py-3 first:pt-0">
                  {isEditing ? (
                    <>
                      <Textarea
                        value={editingDraft}
                        onChange={(e) => setEditingDraft(e.target.value)}
                        rows={3}
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingId(null)}
                          disabled={update.isExecuting}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={
                            update.isExecuting || !editingDraft.trim()
                          }
                          onClick={() =>
                            update.execute({
                              id: n.id,
                              content: editingDraft,
                            })
                          }
                        >
                          {update.isExecuting ? "Saving…" : "Save"}
                        </Button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="whitespace-pre-wrap text-sm">{n.content}</p>
                      <div className="text-muted-foreground flex items-center justify-between gap-2 text-xs">
                        <span>{fmt.format(n.createdAt)}</span>
                        <div className="flex gap-1">
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            onClick={() => {
                              setEditingId(n.id);
                              setEditingDraft(n.content);
                            }}
                          >
                            Edit
                          </Button>
                          <Button
                            type="button"
                            size="xs"
                            variant="ghost"
                            disabled={del.isExecuting}
                            onClick={() => del.execute({ id: n.id })}
                          >
                            Delete
                          </Button>
                        </div>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
