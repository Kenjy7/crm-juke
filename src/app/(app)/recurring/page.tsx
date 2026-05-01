import { Plus, RefreshCw } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { listRecurring } from "@/features/recurring/queries";
import { formatCents, formatDateString } from "@/lib/format";

const INTERVAL_LABEL: Record<string, string> = {
  weekly: "wk",
  monthly: "mo",
  quarterly: "qtr",
  yearly: "yr",
};

export default async function RecurringPage() {
  const rows = await listRecurring();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Recurring invoices"
        description={`${rows.length} ${rows.length === 1 ? "template" : "templates"}`}
        actions={
          <Button render={<Link href="/recurring/new" />}>
            <Plus className="size-4" />
            New recurring
          </Button>
        }
      />

      {rows.length === 0 ? (
        <EmptyState
          icon={RefreshCw}
          title="No recurring invoices yet"
          description="Set up a template once — invoices are issued automatically on schedule."
          action={
            <Button variant="outline" render={<Link href="/recurring/new" />}>
              <Plus className="size-4" />
              Create your first template
            </Button>
          }
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full text-sm">
            <thead className="bg-muted/40 text-muted-foreground text-xs">
              <tr className="text-left">
                <th className="px-3 py-2 font-medium">Title</th>
                <th className="px-3 py-2 font-medium">Customer</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Schedule</th>
                <th className="px-3 py-2 font-medium">Next run</th>
                <th className="px-3 py-2 font-medium text-right">
                  Per invoice
                </th>
                <th className="px-3 py-2 font-medium text-right">Issued</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr
                  key={r.id}
                  className="border-border/60 hover:bg-muted/30 border-t"
                >
                  <td className="px-3 py-2">
                    <Link
                      href={`/recurring/${r.id}`}
                      className="font-medium hover:underline"
                    >
                      {r.title ?? "Untitled"}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{r.companyName ?? "—"}</td>
                  <td className="px-3 py-2">
                    <Badge
                      variant={
                        r.status === "active"
                          ? "default"
                          : r.status === "paused"
                            ? "outline"
                            : "secondary"
                      }
                    >
                      {r.status}
                    </Badge>
                  </td>
                  <td className="text-muted-foreground px-3 py-2 text-xs">
                    every {r.intervalCount}{" "}
                    {INTERVAL_LABEL[r.interval] ?? r.interval}
                  </td>
                  <td className="px-3 py-2 tabular-nums">
                    {formatDateString(r.nextRunDate)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatCents(r.totalCents, r.currency)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {r.issuedCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
