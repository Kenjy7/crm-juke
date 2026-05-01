"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { deleteDefinitionAction } from "@/features/custom-fields/actions";
import type { CustomFieldDefinition } from "@/lib/db/schema";
import { DefinitionFormDialog } from "./definition-form-dialog";

const TYPE_LABELS: Record<string, string> = {
  text: "Text",
  number: "Number",
  date: "Date",
  boolean: "Yes/No",
  select: "Dropdown",
  url: "URL",
};

export function DefinitionsTable({
  definitions,
}: {
  definitions: CustomFieldDefinition[];
}) {
  const remove = useAction(deleteDefinitionAction, {
    onSuccess() {
      toast.success("Field deleted");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  if (definitions.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No custom fields yet.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-muted-foreground text-xs">
          <tr className="text-left">
            <th className="px-3 py-2 font-medium">Label</th>
            <th className="px-3 py-2 font-medium">Key</th>
            <th className="px-3 py-2 font-medium">Type</th>
            <th className="px-3 py-2 font-medium">Required</th>
            <th className="px-3 py-2 font-medium">Position</th>
            <th className="px-3 py-2 font-medium" aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {definitions.map((d) => (
            <tr key={d.id} className="border-border/60 border-t">
              <td className="px-3 py-2 font-medium">{d.label}</td>
              <td className="px-3 py-2 font-mono text-xs">{d.key}</td>
              <td className="px-3 py-2">
                <Badge variant="outline">{TYPE_LABELS[d.type] ?? d.type}</Badge>
                {d.type === "select" && d.options.length > 0 && (
                  <span className="text-muted-foreground ml-2 text-xs">
                    {d.options.slice(0, 3).join(", ")}
                    {d.options.length > 3 && ` +${d.options.length - 3}`}
                  </span>
                )}
              </td>
              <td className="px-3 py-2">{d.required ? "Yes" : "—"}</td>
              <td className="px-3 py-2 tabular-nums">{d.position}</td>
              <td className="px-3 py-2 text-right">
                <div className="flex items-center justify-end gap-1">
                  <DefinitionFormDialog mode="edit" definition={d}>
                    <Button size="sm" variant="ghost">
                      <Pencil className="size-4" />
                    </Button>
                  </DefinitionFormDialog>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={() => {
                      if (confirm(`Delete field "${d.label}"?`)) {
                        remove.execute({ id: d.id });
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
