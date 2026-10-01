"use client";

import { Pencil, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { deleteWebhookAction } from "@/features/webhooks/actions";
import type { WebhookEndpoint } from "@/lib/db/schema";
import { WebhookFormDialog } from "./webhook-form-dialog";

export function WebhooksTable({
  endpoints,
}: {
  endpoints: Omit<WebhookEndpoint, "secret">[];
}) {
  const remove = useAction(deleteWebhookAction, {
    onSuccess() {
      toast.success("Webhook deleted");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  if (endpoints.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">No webhooks yet.</p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-muted-foreground text-xs">
          <tr className="text-left">
            <th className="px-3 py-2 font-medium">URL</th>
            <th className="px-3 py-2 font-medium">Events</th>
            <th className="px-3 py-2 font-medium">Status</th>
            <th className="px-3 py-2 font-medium">Last delivery</th>
            <th className="px-3 py-2 font-medium" aria-label="Row actions" />
          </tr>
        </thead>
        <tbody>
          {endpoints.map((e) => (
            <tr key={e.id} className="border-border/60 border-t">
              <td className="px-3 py-2">
                <p className="truncate font-mono text-xs">{e.url}</p>
                {e.description && (
                  <p className="text-muted-foreground truncate text-xs">
                    {e.description}
                  </p>
                )}
              </td>
              <td className="px-3 py-2 text-xs">
                {(e.events ?? []).length} subscribed
              </td>
              <td className="px-3 py-2">
                <Badge variant={e.enabled ? "default" : "outline"}>
                  {e.enabled ? "Live" : "Paused"}
                </Badge>
                {e.consecutiveFailures > 0 && (
                  <Badge variant="destructive" className="ml-2">
                    {e.consecutiveFailures} fail
                  </Badge>
                )}
              </td>
              <td className="px-3 py-2 text-xs tabular-nums">
                {e.lastDeliveryAt
                  ? `${e.lastDeliveryAt.toISOString().slice(0, 16).replace("T", " ")} · ${e.lastStatusCode ?? "?"}`
                  : "never"}
              </td>
              <td className="px-3 py-2 text-right">
                <div className="flex items-center justify-end gap-1">
                  <WebhookFormDialog mode="edit" endpoint={e}>
                    <Button size="sm" variant="ghost">
                      <Pencil className="size-4" />
                    </Button>
                  </WebhookFormDialog>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    disabled={remove.isExecuting}
                    onClick={() => {
                      if (confirm("Delete this webhook?")) {
                        remove.execute({ id: e.id });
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
