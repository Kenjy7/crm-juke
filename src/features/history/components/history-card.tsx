import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { HistoryTimeline } from "@/features/history/components/history-timeline";
import type { HistoryItem } from "@/features/history/queries";
import { InteractionComposer } from "@/features/notes/components/interaction-composer";
import type { NoteRelatedType } from "@/features/notes/schemas";

/**
 * One chronological story per customer: log a call, a WhatsApp message or a
 * note at the top, read everything that ever happened underneath.
 */
export function HistoryCard({
  relatedType,
  relatedId,
  items,
}: {
  relatedType: NoteRelatedType;
  relatedId: string;
  items: HistoryItem[];
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          History{" "}
          {items.length > 0 && (
            <span className="text-muted-foreground text-xs font-normal">
              ({items.length})
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        <InteractionComposer
          mode="create"
          relatedType={relatedType}
          relatedId={relatedId}
        />
        <HistoryTimeline items={items} />
      </CardContent>
    </Card>
  );
}
