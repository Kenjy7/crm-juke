import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DailyLimitForm, ExclusionsManager } from "@/features/outreach/components/exclusions-manager";
import { getQueueStatus, listExclusions } from "@/features/outreach/queries";

export default async function OutreachExclusionsPage() {
  const [rows, queue] = await Promise.all([listExclusions(), getQueueStatus()]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button variant="ghost" size="sm" render={<Link href="/leads/outreach" />}>
          <ArrowLeft className="size-4" />
          Outreach
        </Button>
      </div>
      <PageHeader
        eyebrow="Outreach"
        title="Exclusions"
        description="Addresses and domains outreach never mails. A whole domain also covers its subdomains. Every queued mail is checked against this list right before it goes out."
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Exclusion list</CardTitle>
        </CardHeader>
        <CardContent>
          <ExclusionsManager rows={rows} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Daily send limit</CardTitle>
          <CardDescription>
            First mails and follow-ups together, counted from midnight Brussels time. {queue.note}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <DailyLimitForm dailyLimit={queue.dailyLimit} />
        </CardContent>
      </Card>
    </div>
  );
}
