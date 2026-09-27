import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import {
  CAMPAIGN_STATUS_LABELS,
  type CampaignStatus,
} from "@/features/campaigns/schemas";
import type { CampaignListItem } from "@/features/campaigns/queries";
import { formatDateTime } from "@/lib/format";

const STATUS_VARIANT: Record<
  CampaignStatus,
  "default" | "secondary" | "outline" | "destructive"
> = {
  draft: "outline",
  scheduled: "secondary",
  sending: "secondary",
  sent: "default",
  paused: "outline",
  cancelled: "destructive",
};

function rate(part: number, whole: number): string {
  if (whole === 0) return "—";
  return `${Math.round((part / whole) * 100)}%`;
}

export function CampaignsTable({ campaigns }: { campaigns: CampaignListItem[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-muted-foreground text-xs">
          <tr className="text-left">
            <th className="px-3 py-2 font-medium">Campaign</th>
            <th className="px-3 py-2 font-medium">Audience</th>
            <th className="px-3 py-2 font-medium">Status</th>
            <th className="px-3 py-2 text-right font-medium">Sent</th>
            <th className="px-3 py-2 text-right font-medium">Opened</th>
            <th className="px-3 py-2 text-right font-medium">Clicked</th>
            <th className="px-3 py-2 text-right font-medium">Unsub.</th>
          </tr>
        </thead>
        <tbody>
          {campaigns.map((c) => (
            <tr key={c.id} className="border-border/60 border-t">
              <td className="px-3 py-2">
                <Link
                  href={`/marketing/campaigns/${c.id}`}
                  className="font-medium hover:underline"
                >
                  {c.name}
                </Link>
                <p className="text-muted-foreground text-xs">{c.subject}</p>
              </td>
              <td className="text-muted-foreground px-3 py-2 text-xs">
                {c.segmentName ?? "Everyone"}
              </td>
              <td className="px-3 py-2">
                <Badge variant={STATUS_VARIANT[c.status as CampaignStatus]}>
                  {CAMPAIGN_STATUS_LABELS[c.status as CampaignStatus]}
                </Badge>
                {c.scheduledAt && c.status === "scheduled" && (
                  <p className="text-muted-foreground mt-1 text-xs">
                    {formatDateTime(c.scheduledAt)}
                  </p>
                )}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {c.sentCount}
                {c.recipientCount > 0 && (
                  <span className="text-muted-foreground">
                    {" "}
                    / {c.recipientCount}
                  </span>
                )}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {rate(c.openCount, c.sentCount)}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {rate(c.clickCount, c.sentCount)}
              </td>
              <td className="px-3 py-2 text-right tabular-nums">
                {c.unsubscribeCount}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
