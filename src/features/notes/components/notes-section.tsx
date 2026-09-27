import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InteractionComposer } from "@/features/notes/components/interaction-composer";
import { NoteItem } from "@/features/notes/components/note-item";
import type { NoteRelatedType } from "@/features/notes/schemas";
import type { Note } from "@/lib/db/schema";

export function NotesSection({
  relatedType,
  relatedId,
  notes,
}: {
  relatedType: NoteRelatedType;
  relatedId: string;
  notes: Note[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          Notes &amp; interactions{" "}
          {notes.length > 0 && (
            <span className="text-muted-foreground text-xs font-normal">
              ({notes.length})
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <InteractionComposer
          mode="create"
          relatedType={relatedType}
          relatedId={relatedId}
        />

        {notes.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nothing logged yet.</p>
        ) : (
          <ul className="divide-y">
            {notes.map((n) => (
              <li key={n.id} className="py-3 first:pt-0">
                <NoteItem note={n} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
