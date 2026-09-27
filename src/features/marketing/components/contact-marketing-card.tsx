"use client";

import Link from "next/link";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { setMarketingOptOutAction } from "@/features/marketing/actions";
import { formatDate } from "@/lib/format";

type CampaignActivity = {
  campaignId: string;
  campaignName: string;
  sentAt: Date | null;
  openedAt: Date | null;
  clickedAt: Date | null;
  unsubscribedAt: Date | null;
};

type Enrollment = {
  id: string;
  sequenceId: string;
  sequenceName: string;
  status: string;
  currentStep: number;
  nextRunAt: Date | null;
};

export function ContactMarketingCard({
  contactId,
  optedOutAt,
  campaigns,
  enrollments,
}: {
  contactId: string;
  optedOutAt: Date | null;
  campaigns: CampaignActivity[];
  enrollments: Enrollment[];
}) {
  const setOptOut = useAction(setMarketingOptOutAction, {
    onSuccess({ data }) {
      toast.success(
        data?.optOut ? "Marketing email stopped" : "Marketing email allowed",
      );
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const optedOut = optedOutAt !== null;

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">Marketing</CardTitle>
        <Badge variant={optedOut ? "outline" : "default"}>
          {optedOut ? "Unsubscribed" : "Subscribed"}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {optedOut && (
          <p className="text-muted-foreground">
            Opted out on {formatDate(optedOutAt)}. Campaigns and sequences skip
            this contact; one-to-one email still works.
          </p>
        )}

        {enrollments.length > 0 && (
          <div className="space-y-1">
            <p className="text-muted-foreground text-xs font-medium uppercase">
              Sequences
            </p>
            {enrollments.map((e) => (
              <p key={e.id}>
                <Link
                  href={`/marketing/sequences/${e.sequenceId}`}
                  className="hover:underline"
                >
                  {e.sequenceName}
                </Link>{" "}
                <span className="text-muted-foreground">
                  · {e.status} · step {e.currentStep}
                  {e.nextRunAt ? ` · next ${formatDate(e.nextRunAt)}` : ""}
                </span>
              </p>
            ))}
          </div>
        )}

        {campaigns.length > 0 && (
          <div className="space-y-1">
            <p className="text-muted-foreground text-xs font-medium uppercase">
              Campaigns
            </p>
            {campaigns.slice(0, 5).map((c) => (
              <p key={c.campaignId}>
                <Link
                  href={`/marketing/campaigns/${c.campaignId}`}
                  className="hover:underline"
                >
                  {c.campaignName}
                </Link>{" "}
                <span className="text-muted-foreground">
                  · {c.sentAt ? formatDate(c.sentAt) : "—"}
                  {c.clickedAt
                    ? " · clicked"
                    : c.openedAt
                      ? " · opened"
                      : " · not opened"}
                </span>
              </p>
            ))}
          </div>
        )}

        {campaigns.length === 0 && enrollments.length === 0 && (
          <p className="text-muted-foreground">
            No campaigns or sequences yet.
          </p>
        )}

        <Button
          size="sm"
          variant="outline"
          disabled={setOptOut.isExecuting}
          onClick={() => setOptOut.execute({ contactId, optOut: !optedOut })}
        >
          {optedOut ? "Allow marketing email" : "Stop marketing email"}
        </Button>
      </CardContent>
    </Card>
  );
}
