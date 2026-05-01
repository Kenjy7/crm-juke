"use client";

import { Pause, Play, Square, Trash2, Zap } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  deleteRecurringAction,
  runRecurringNowAction,
  setRecurringStatusAction,
} from "@/features/recurring/actions";
import type { SubscriptionStatus } from "@/features/recurring/schemas";

export function RecurringActions({
  id,
  status,
}: {
  id: string;
  status: SubscriptionStatus;
}) {
  const router = useRouter();

  const setStatus = useAction(setRecurringStatusAction, {
    onSuccess() {
      toast.success("Status updated");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const runNow = useAction(runRecurringNowAction, {
    onSuccess({ data }) {
      toast.success(`Invoice ${data?.number ?? ""} created`);
      if (data?.invoiceId) router.push(`/invoices/${data.invoiceId}`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const remove = useAction(deleteRecurringAction, {
    onSuccess() {
      toast.success("Recurring invoice deleted");
      router.push("/recurring");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        disabled={runNow.isExecuting || status === "ended"}
        onClick={() => runNow.execute({ id })}
      >
        <Zap className="size-4" />
        Run now
      </Button>
      {status === "active" ? (
        <Button
          variant="outline"
          size="sm"
          disabled={setStatus.isExecuting}
          onClick={() => setStatus.execute({ id, status: "paused" })}
        >
          <Pause className="size-4" />
          Pause
        </Button>
      ) : status === "paused" ? (
        <Button
          variant="outline"
          size="sm"
          disabled={setStatus.isExecuting}
          onClick={() => setStatus.execute({ id, status: "active" })}
        >
          <Play className="size-4" />
          Resume
        </Button>
      ) : null}
      {status !== "ended" && (
        <Button
          variant="outline"
          size="sm"
          disabled={setStatus.isExecuting}
          onClick={() => setStatus.execute({ id, status: "ended" })}
        >
          <Square className="size-4" />
          End
        </Button>
      )}
      <Button
        variant="outline"
        size="sm"
        className="text-destructive hover:text-destructive"
        disabled={remove.isExecuting}
        onClick={() => {
          if (confirm("Delete this recurring template? Past invoices stay.")) {
            remove.execute({ id });
          }
        }}
      >
        <Trash2 className="size-4" />
        Delete
      </Button>
    </div>
  );
}
