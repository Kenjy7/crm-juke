import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BookingLinkForm, DailyLimitForm, ExclusionsManager, RegionsForm } from "@/features/outreach/components/exclusions-manager";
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

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Booking link</CardTitle>
          <CardDescription>
            With a link here, the AI reply to an interested lead points at your calendar instead of proposing two
            moments. A Calendly booking moves the lead to “Gesprek gepland” through the webhook
            /api/webhooks/calendly (set CALENDLY_WEBHOOK_SECRET).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BookingLinkForm bookingUrl={queue.bookingUrl} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Regions</CardTitle>
          <CardDescription>
            Cold mail only goes to businesses with a postal code in these provinces. Every mail also has to go to a
            shared inbox (info@, contact@…) unless you record consent, and to an SME (fewer than 250 employees; an
            unknown headcount counts as one).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <RegionsForm regions={queue.regions} />
        </CardContent>
      </Card>
    </div>
  );
}
