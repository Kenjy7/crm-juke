"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { deleteSegmentAction } from "@/features/segments/actions";
import { SEGMENT_FIELD_META, type SegmentRule } from "@/features/segments/schemas";
import type { Segment, Tag } from "@/lib/db/schema";
import { SegmentFormDialog } from "./segment-form-dialog";

function describeRules(segment: Segment, tags: Pick<Tag, "id" | "name">[]) {
  const rules = segment.rules as SegmentRule[];
  if (rules.length === 0) return "Everyone you may email";
  return rules
    .map((rule) => {
      const label = SEGMENT_FIELD_META[rule.field]?.label ?? rule.field;
      const value =
        SEGMENT_FIELD_META[rule.field]?.input === "tag"
          ? (tags.find((t) => t.id === rule.value)?.name ?? "a tag")
          : rule.value;
      return `${label} ${rule.op.replace("_", " ")} ${value}`;
    })
    .join(segment.match === "all" ? " and " : " or ");
}

export function SegmentsTable({
  segments,
  counts,
  tags,
}: {
  segments: Segment[];
  counts: Record<string, number>;
  tags: Pick<Tag, "id" | "name">[];
}) {
  const remove = useAction(deleteSegmentAction, {
    onSuccess() {
      toast.success("Segment deleted");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-muted-foreground text-xs">
          <tr className="text-left">
            <th className="px-3 py-2 font-medium">Name</th>
            <th className="px-3 py-2 font-medium">Rules</th>
            <th className="px-3 py-2 text-right font-medium">Contacts</th>
            <th className="px-3 py-2 font-medium" aria-label="Row actions" />
          </tr>
        </thead>
        <tbody>
          {segments.map((segment) => (
            <tr key={segment.id} className="border-border/60 border-t">
              <td className="px-3 py-2">
                <p className="font-medium">{segment.name}</p>
                {segment.description && (
                  <p className="text-muted-foreground text-xs">
                    {segment.description}
                  </p>
                )}
              </td>
              <td className="text-muted-foreground max-w-md px-3 py-2 text-xs">
                {describeRules(segment, tags)}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {counts[segment.id] ?? 0}
              </td>
              <td className="px-3 py-2 text-right">
                <div className="flex items-center justify-end gap-1">
                  <SegmentFormDialog mode="edit" segment={segment} tags={tags}>
                    <Button size="sm" variant="ghost" aria-label="Edit segment">
                      <Pencil className="size-4" />
                    </Button>
                  </SegmentFormDialog>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    disabled={remove.isExecuting}
                    aria-label="Delete segment"
                    onClick={() => {
                      if (confirm(`Delete segment "${segment.name}"?`)) {
                        remove.execute({ id: segment.id });
                      }
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
