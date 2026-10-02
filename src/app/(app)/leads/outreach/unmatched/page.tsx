import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { UnmatchedList } from "@/features/outreach/components/unmatched-list";
import { listUnmatched } from "@/features/outreach/queries";

export default async function OutreachUnmatchedPage() {
  const { rows, options } = await listUnmatched();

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
        title="Unmatched answers"
        description="Mails that look like an answer to outreach (“Re:” on one of our subjects) but came from an address or domain we couldn't link to a lead. Assign each to the prospect it belongs to; the sequence then pauses like for any answer."
      />
      <Card>
        <CardContent className="py-4">
          <UnmatchedList rows={rows} options={options} />
        </CardContent>
      </Card>
    </div>
  );
}
