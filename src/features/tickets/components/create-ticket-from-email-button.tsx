"use client";

import { LifeBuoy } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createTicketFromEmailAction } from "@/features/tickets/actions";

export function CreateTicketFromEmailButton({ emailId }: { emailId: string }) {
  const router = useRouter();

  const create = useAction(createTicketFromEmailAction, {
    onSuccess({ data }) {
      if (!data) return;
      toast.success(
        data.existed
          ? "This mail already has a ticket"
          : "Ticket created from this mail",
      );
      router.push(`/tickets/${data.id}`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <Button
      variant="ghost"
      size="sm"
      className="shrink-0"
      disabled={create.isExecuting}
      onClick={() => create.execute({ emailId })}
    >
      <LifeBuoy className="size-4" />
      {create.isExecuting ? "Creating…" : "Ticket"}
    </Button>
  );
}
