"use client";

import { Power, Trash2 } from "lucide-react";
import Link from "next/link";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  deleteSequenceAction,
  toggleSequenceAction,
} from "@/features/sequences/actions";
import type { SequenceListItem } from "@/features/sequences/queries";

export function SequencesTable({ rows }: { rows: SequenceListItem[] }) {
  const toggle = useAction(toggleSequenceAction, {
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const remove = useAction(deleteSequenceAction, {
    onSuccess() {
      toast.success("Sequence deleted");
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
            <th className="px-3 py-2 font-medium">Sequence</th>
            <th className="px-3 py-2 font-medium">Segment</th>
            <th className="px-3 py-2 text-right font-medium">Steps</th>
            <th className="px-3 py-2 text-right font-medium">Active</th>
            <th className="px-3 py-2 text-right font-medium">Finished</th>
            <th className="px-3 py-2 font-medium">Status</th>
            <th className="px-3 py-2 font-medium" aria-label="Row actions" />
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id} className="border-border/60 border-t">
              <td className="px-3 py-2">
                <Link
                  href={`/marketing/sequences/${s.id}`}
                  className="font-medium hover:underline"
                >
                  {s.name}
                </Link>
                {s.description && (
                  <p className="text-muted-foreground text-xs">
                    {s.description}
                  </p>
                )}
              </td>
              <td className="text-muted-foreground px-3 py-2 text-xs">
                {s.segmentName ?? "Manual"}
                {s.autoEnroll && s.segmentName ? " · auto-enrol" : ""}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {s.stepCount}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {s.activeCount}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {s.completedCount}
              </td>
              <td className="px-3 py-2">
                <Badge variant={s.enabled ? "default" : "outline"}>
                  {s.enabled ? "Active" : "Paused"}
                </Badge>
              </td>
              <td className="px-3 py-2 text-right">
                <div className="flex items-center justify-end gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={toggle.isExecuting}
                    aria-label={s.enabled ? "Pause" : "Activate"}
                    onClick={() => toggle.execute({ id: s.id })}
                  >
                    <Power className="size-4" />
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    disabled={remove.isExecuting}
                    aria-label="Delete sequence"
                    onClick={() => {
                      if (
                        confirm(
                          `Delete "${s.name}"? Its enrolments and history go with it.`,
                        )
                      ) {
                        remove.execute({ id: s.id });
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
