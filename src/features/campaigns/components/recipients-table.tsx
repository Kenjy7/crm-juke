import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import type { CampaignRecipientRow } from "@/features/campaigns/queries";
import { formatDateTime } from "@/lib/format";

const STATUS_LABEL: Record<string, string> = {
  pending: "Queued",
  sent: "Sent",
  failed: "Failed",
  skipped: "Skipped",
};

export function RecipientsTable({ rows }: { rows: CampaignRecipientRow[] }) {
  if (rows.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        No recipients yet — queue the campaign to build the list.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead className="bg-muted/40 text-muted-foreground text-xs">
          <tr className="text-left">
            <th className="px-3 py-2 font-medium">Contact</th>
            <th className="px-3 py-2 font-medium">Status</th>
            <th className="px-3 py-2 font-medium">Opened</th>
            <th className="px-3 py-2 font-medium">Clicked</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-border/60 border-t">
              <td className="px-3 py-2">
                <Link
                  href={`/contacts/${r.contactId}`}
                  className="font-medium hover:underline"
                >
                  {[r.firstName, r.lastName].filter(Boolean).join(" ")}
                </Link>
                <p className="text-muted-foreground text-xs">
                  {r.email}
                  {r.companyName ? ` · ${r.companyName}` : ""}
                </p>
                {r.error && (
                  <p className="text-destructive text-xs">{r.error}</p>
                )}
              </td>
              <td className="px-3 py-2">
                <Badge
                  variant={
                    r.status === "sent"
                      ? "default"
                      : r.status === "failed"
                        ? "destructive"
                        : "outline"
                  }
                >
                  {STATUS_LABEL[r.status] ?? r.status}
                </Badge>
                {r.unsubscribedAt && (
                  <p className="text-muted-foreground mt-1 text-xs">
                    Unsubscribed
                  </p>
                )}
              </td>
              <td className="text-muted-foreground px-3 py-2 text-xs">
                {r.openedAt
                  ? `${formatDateTime(r.openedAt)}${r.openCount > 1 ? ` (${r.openCount}×)` : ""}`
                  : "—"}
              </td>
              <td className="text-muted-foreground px-3 py-2 text-xs">
                {r.clickedAt
                  ? `${formatDateTime(r.clickedAt)}${r.clickCount > 1 ? ` (${r.clickCount}×)` : ""}`
                  : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
