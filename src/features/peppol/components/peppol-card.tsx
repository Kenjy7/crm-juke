"use client";

import { Download, Send } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { sendPeppolAction } from "@/features/peppol/actions";

const STATUS_VARIANT: Record<
  string,
  "default" | "outline" | "secondary" | "destructive"
> = {
  queued: "outline",
  sent: "default",
  delivered: "default",
  failed: "destructive",
};

const STATUS_LABEL: Record<string, string> = {
  queued: "Queued",
  sent: "Sent",
  delivered: "Delivered",
  failed: "Failed",
};

export function PeppolCard({
  invoiceId,
  status,
  sentAt,
  messageId,
  error,
  enabledForWorkspace,
  storecoveConfigured,
  invoiceStatus,
}: {
  invoiceId: string;
  status: string | null;
  sentAt: Date | null;
  messageId: string | null;
  error: string | null;
  enabledForWorkspace: boolean;
  storecoveConfigured: boolean;
  invoiceStatus: string;
}) {
  const send = useAction(sendPeppolAction, {
    onSuccess() {
      toast.success("Submitted to Peppol network");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const blockedReason =
    !storecoveConfigured
      ? "Storecove is not configured. Set STORECOVE_API_TOKEN."
      : !enabledForWorkspace
        ? "Peppol is not enabled in workspace settings."
        : invoiceStatus === "draft"
          ? "Mark the invoice as sent before dispatching it."
          : status === "sent" || status === "delivered"
            ? "Already sent."
            : null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Send className="size-4" />
          E-invoicing (Peppol)
          {status && (
            <Badge
              variant={STATUS_VARIANT[status] ?? "outline"}
              className="ml-2"
            >
              {STATUS_LABEL[status] ?? status}
            </Badge>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <p className="text-muted-foreground">
          Mandatory for B2B invoicing in Belgium from 2026 onwards. Send
          structured (UBL) invoices over the Peppol network — no PDF needed.
        </p>

        {sentAt && (
          <p className="text-muted-foreground text-xs">
            Submitted {sentAt.toISOString().slice(0, 10)}
            {messageId && ` · message ${messageId.slice(0, 8)}…`}
          </p>
        )}
        {error && (
          <p className="text-destructive text-xs whitespace-pre-wrap">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            render={
              <a
                href={`/invoices/${invoiceId}/peppol`}
                target="_blank"
                rel="noreferrer"
              >
                <Download className="size-4" />
                Download UBL
              </a>
            }
          />
          <Button
            size="sm"
            disabled={!!blockedReason || send.isExecuting}
            onClick={() => send.execute({ id: invoiceId })}
            title={blockedReason ?? undefined}
          >
            <Send className="size-4" />
            {send.isExecuting ? "Sending…" : "Send via Peppol"}
          </Button>
        </div>

        {blockedReason && (
          <p className="text-muted-foreground text-xs">{blockedReason}</p>
        )}
      </CardContent>
    </Card>
  );
}
