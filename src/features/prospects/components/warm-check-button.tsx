"use client";

import { Flame } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { runWarmCheckAction } from "@/features/prospects/actions";

/** Runs the hourly warm check now. */
export function WarmCheckButton() {
  const run = useAction(runWarmCheckAction, {
    onSuccess({ data }) {
      if (!data) return;
      const parts = [
        `${data.checked} checked`,
        `${data.warm} warm`,
        data.analysed > 0 && `${data.analysed} analysed by AI`,
        data.dismissed > 0 && `${data.dismissed} filtered out`,
      ].filter(Boolean);
      toast.success(parts.join(" · "), {
        description:
          data.checksLeftToday === 0
            ? "Daily limit reached; the rest is checked tomorrow."
            : `${data.checksLeftToday} checks left today. The rest runs every hour.`,
      });
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <Button variant="outline" disabled={run.isExecuting} onClick={() => run.execute()}>
      <Flame className="size-4" />
      {run.isExecuting ? "Checking…" : "Run warm check"}
    </Button>
  );
}
