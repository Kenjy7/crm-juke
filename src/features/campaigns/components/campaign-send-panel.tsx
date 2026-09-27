"use client";

import { Ban, Pause, Play, Rocket, Zap } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  cancelCampaignAction,
  pauseCampaignAction,
  queueCampaignAction,
  resumeCampaignAction,
  sendNextBatchAction,
} from "@/features/campaigns/actions";
import type { Campaign } from "@/lib/db/schema";

export function CampaignSendPanel({
  campaign,
  pending,
}: {
  campaign: Campaign;
  pending: number;
}) {
  const [scheduleAt, setScheduleAt] = useState("");

  const queue = useAction(queueCampaignAction, {
    onSuccess({ data }) {
      toast.success(
        data?.recipients
          ? `Queued for ${data.recipients} contact${data.recipients === 1 ? "" : "s"}`
          : "Campaign queued",
      );
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const sendBatch = useAction(sendNextBatchAction, {
    onSuccess({ data }) {
      toast.success(
        data ? `Sent ${data.sent}, failed ${data.failed}` : "Batch sent",
      );
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const pause = useAction(pauseCampaignAction);
  const resume = useAction(resumeCampaignAction);
  const cancel = useAction(cancelCampaignAction, {
    onSuccess() {
      toast.success("Campaign cancelled");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const busy =
    queue.isExecuting ||
    sendBatch.isExecuting ||
    pause.isExecuting ||
    resume.isExecuting ||
    cancel.isExecuting;

  if (campaign.status === "sent" || campaign.status === "cancelled") {
    return null;
  }

  return (
    <div className="space-y-4 rounded-lg border p-4">
      <div>
        <h2 className="font-medium">Sending</h2>
        <p className="text-muted-foreground text-sm">
          Mail goes out from your connected mailbox, in batches of 25 every
          five minutes — Microsoft won&apos;t let us fire a whole list at
          once.
        </p>
      </div>

      {campaign.status === "draft" || campaign.status === "scheduled" ? (
        <div className="flex flex-wrap items-end gap-3">
          <Field className="w-60">
            <FieldLabel htmlFor="schedule-at">Schedule for (optional)</FieldLabel>
            <Input
              id="schedule-at"
              type="datetime-local"
              value={scheduleAt}
              onChange={(e) => setScheduleAt(e.target.value)}
            />
          </Field>
          <Button
            disabled={busy}
            onClick={() =>
              queue.execute({
                id: campaign.id,
                scheduledAt: scheduleAt
                  ? new Date(scheduleAt).toISOString()
                  : null,
              })
            }
          >
            <Rocket className="size-4" />
            {scheduleAt ? "Schedule" : "Queue for sending"}
          </Button>
        </div>
      ) : null}

      {(campaign.status === "scheduled" || campaign.status === "sending") && (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy || pending === 0}
            onClick={() => sendBatch.execute({ id: campaign.id })}
          >
            <Zap className="size-4" />
            Send next 10 now
          </Button>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => pause.execute({ id: campaign.id })}
          >
            <Pause className="size-4" />
            Pause
          </Button>
        </div>
      )}

      {campaign.status === "paused" && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => resume.execute({ id: campaign.id })}
        >
          <Play className="size-4" />
          Resume
        </Button>
      )}

      {campaign.status !== "draft" && (
        <Button
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive"
          disabled={busy}
          onClick={() => {
            if (
              confirm(
                `Cancel "${campaign.name}"? Everyone who hasn't received it yet never will.`,
              )
            ) {
              cancel.execute({ id: campaign.id });
            }
          }}
        >
          <Ban className="size-4" />
          Cancel campaign
        </Button>
      )}

      {campaign.lastError && (
        <p className="text-destructive text-sm">{campaign.lastError}</p>
      )}
    </div>
  );
}
