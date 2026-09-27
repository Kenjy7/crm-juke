import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CampaignEditor } from "@/features/campaigns/components/campaign-editor";
import { CampaignSendPanel } from "@/features/campaigns/components/campaign-send-panel";
import { RecipientsTable } from "@/features/campaigns/components/recipients-table";
import {
  getCampaign,
  getCampaignProgress,
  listCampaignRecipients,
} from "@/features/campaigns/queries";
import {
  CAMPAIGN_STATUS_LABELS,
  type CampaignStatus,
} from "@/features/campaigns/schemas";
import { listSegments } from "@/features/segments/queries";

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border px-4 py-3">
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}

export default async function CampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const campaign = await getCampaign(id);
  if (!campaign) notFound();

  const [segments, progress, recipients] = await Promise.all([
    listSegments(),
    getCampaignProgress(id),
    listCampaignRecipients(id),
  ]);

  const status = campaign.status as CampaignStatus;
  const readOnly = status !== "draft" && status !== "scheduled";
  const openRate =
    progress.sent > 0
      ? `${Math.round((progress.opened / progress.sent) * 100)}%`
      : "—";
  const clickRate =
    progress.sent > 0
      ? `${Math.round((progress.clicked / progress.sent) * 100)}%`
      : "—";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow={
          <Link
            href="/marketing"
            className="inline-flex items-center gap-1 hover:underline"
          >
            <ArrowLeft className="size-3" />
            Campaigns
          </Link>
        }
        title={campaign.name}
        description={campaign.subject}
        badges={<Badge>{CAMPAIGN_STATUS_LABELS[status]}</Badge>}
        actions={
          <Button variant="outline" render={<Link href="/marketing" />}>
            Back to campaigns
          </Button>
        }
      />

      {progress.total > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Recipients" value={progress.total} />
          <Stat label="Sent" value={progress.sent} />
          <Stat label="Queued" value={progress.pending} />
          <Stat label="Opened" value={openRate} />
          <Stat label="Clicked" value={clickRate} />
          <Stat label="Unsubscribed" value={progress.unsubscribed} />
        </div>
      )}

      <CampaignSendPanel campaign={campaign} pending={progress.pending} />

      <CampaignEditor
        campaign={campaign}
        segments={segments}
        readOnly={readOnly}
      />

      <div className="space-y-3">
        <h2 className="font-medium">Recipients</h2>
        <RecipientsTable rows={recipients} />
      </div>
    </div>
  );
}
