"use client";

import { Pencil, Power, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  deleteAutomationAction,
  toggleAutomationAction,
} from "@/features/automations/actions";
import { TRIGGER_LABELS } from "@/features/automations/schemas";
import type { Automation } from "@/lib/db/schema";
import { AutomationFormDialog } from "./automation-form-dialog";

export function AutomationsTable({
  automations,
}: {
  automations: Automation[];
}) {
  const toggle = useAction(toggleAutomationAction, {
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const remove = useAction(deleteAutomationAction, {
    onSuccess() {
      toast.success("Automation deleted");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  if (automations.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No automations yet. Create one to fire actions automatically.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-muted-foreground text-xs">
          <tr className="text-left">
            <th className="px-3 py-2 font-medium">Name</th>
            <th className="px-3 py-2 font-medium">Trigger</th>
            <th className="px-3 py-2 font-medium">Actions</th>
            <th className="px-3 py-2 font-medium">Status</th>
            <th className="px-3 py-2 font-medium text-right">Runs</th>
            <th className="px-3 py-2 font-medium" aria-label="Row actions" />
          </tr>
        </thead>
        <tbody>
          {automations.map((a) => (
            <tr key={a.id} className="border-border/60 border-t">
              <td className="px-3 py-2">
                <p className="font-medium">{a.name}</p>
                {a.description && (
                  <p className="text-muted-foreground text-xs">
                    {a.description}
                  </p>
                )}
              </td>
              <td className="px-3 py-2">{TRIGGER_LABELS[a.trigger]}</td>
              <td className="px-3 py-2 tabular-nums">
                {(a.actions ?? []).length}
              </td>
              <td className="px-3 py-2">
                <Badge variant={a.enabled ? "default" : "outline"}>
                  {a.enabled ? "Enabled" : "Disabled"}
                </Badge>
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {a.runCount}
              </td>
              <td className="px-3 py-2 text-right">
                <div className="flex items-center justify-end gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={toggle.isExecuting}
                    onClick={() => toggle.execute({ id: a.id })}
                    aria-label={a.enabled ? "Disable" : "Enable"}
                  >
                    <Power className="size-4" />
                  </Button>
                  <AutomationFormDialog mode="edit" automation={a}>
                    <Button size="sm" variant="ghost">
                      <Pencil className="size-4" />
                    </Button>
                  </AutomationFormDialog>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    disabled={remove.isExecuting}
                    onClick={() => {
                      if (confirm(`Delete automation "${a.name}"?`)) {
                        remove.execute({ id: a.id });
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
