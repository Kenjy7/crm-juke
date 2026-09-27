import { Mail, Plus } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { CampaignCreateDialog } from "@/features/campaigns/components/campaign-create-dialog";
import { CampaignsTable } from "@/features/campaigns/components/campaigns-table";
import { listCampaigns } from "@/features/campaigns/queries";
import { listSegments } from "@/features/segments/queries";

export default async function MarketingPage() {
  const [campaigns, segments] = await Promise.all([
    listCampaigns(),
    listSegments(),
  ]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Campaigns"
        description="One-off mailings to a segment, sent from your own mailbox, with opens, clicks and unsubscribes tracked."
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" render={<Link href="/marketing/segments" />}>
              Segments
            </Button>
            <Button
              variant="outline"
              render={<Link href="/marketing/sequences" />}
            >
              Sequences
            </Button>
            <CampaignCreateDialog segments={segments}>
              <Button>
                <Plus className="size-4" />
                New campaign
              </Button>
            </CampaignCreateDialog>
          </div>
        }
      />

      {campaigns.length === 0 ? (
        <EmptyState
          icon={Mail}
          title="No campaigns yet"
          description="Write once, send to a segment, and see who opened and clicked."
          action={
            <CampaignCreateDialog segments={segments}>
              <Button variant="outline">
                <Plus className="size-4" />
                Create your first campaign
              </Button>
            </CampaignCreateDialog>
          }
        />
      ) : (
        <CampaignsTable campaigns={campaigns} />
      )}
    </div>
  );
}
