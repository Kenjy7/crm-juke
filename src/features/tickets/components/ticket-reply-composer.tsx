"use client";

import { Lock, Send } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { addTicketMessageAction } from "@/features/tickets/actions";
import type { TicketMessageKind } from "@/features/tickets/schemas";

export function TicketReplyComposer({ ticketId }: { ticketId: string }) {
  const [kind, setKind] = useState<TicketMessageKind>("reply");
  const [body, setBody] = useState("");

  const add = useAction(addTicketMessageAction, {
    onSuccess() {
      setBody("");
      toast.success(kind === "note" ? "Note added" : "Reply logged");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <div className="space-y-3">
      <Tabs value={kind} onValueChange={(v) => setKind(v as TicketMessageKind)}>
        <TabsList className="grid w-full max-w-xs grid-cols-2">
          <TabsTrigger value="reply">Reply</TabsTrigger>
          <TabsTrigger value="note">Internal note</TabsTrigger>
        </TabsList>
      </Tabs>

      <Textarea
        rows={4}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder={
          kind === "note"
            ? "Context for your colleagues — the customer never sees this."
            : "What did you answer the customer?"
        }
      />

      <div className="flex items-center justify-between gap-3">
        <p className="text-muted-foreground text-xs">
          {kind === "note"
            ? "Internal notes stay inside the CRM."
            : "Logs your answer on the ticket timeline. Sending the mail itself still happens from the Inbox."}
        </p>
        <Button
          disabled={add.isExecuting || body.trim() === ""}
          onClick={() => add.execute({ ticketId, kind, body })}
        >
          {kind === "note" ? (
            <Lock className="size-4" />
          ) : (
            <Send className="size-4" />
          )}
          {add.isExecuting
            ? "Saving…"
            : kind === "note"
              ? "Add note"
              : "Log reply"}
        </Button>
      </div>
    </div>
  );
}
