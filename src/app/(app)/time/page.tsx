import { Clock } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { listDealsForSelect } from "@/features/deals/queries";
import { TimeEntriesList } from "@/features/time/components/time-entries-list";
import { TimeEntryForm } from "@/features/time/components/time-entry-form";
import { listTimeEntries } from "@/features/time/queries";

function formatTotalHours(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export default async function TimePage() {
  const [rows, deals] = await Promise.all([
    listTimeEntries({ limit: 200 }),
    listDealsForSelect(),
  ]);

  const totalMinutes = rows.reduce((sum, r) => sum + r.entry.minutes, 0);
  const unbilledMinutes = rows
    .filter((r) => !r.entry.invoicedAt)
    .reduce((sum, r) => sum + r.entry.minutes, 0);
  const unbilledValueCents = rows
    .filter((r) => !r.entry.invoicedAt)
    .reduce(
      (sum, r) =>
        sum + (BigInt(r.entry.minutes) * r.entry.hourlyRateCents) / 60n,
      0n,
    );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Time"
        description={
          <>
            {formatTotalHours(totalMinutes)} logged ·{" "}
            <span className="text-foreground font-medium">
              {formatTotalHours(unbilledMinutes)}
            </span>{" "}
            unbilled
            {unbilledValueCents > 0n && (
              <>
                {" · "}
                <span className="font-mono tabular-nums">
                  €{(Number(unbilledValueCents) / 100).toFixed(2)}
                </span>{" "}
                ready to invoice
              </>
            )}
          </>
        }
      />

      {deals.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="No deals yet"
          description="Time entries are linked to a deal — add one first."
        />
      ) : (
        <>
          <TimeEntryForm deals={deals} />
          <TimeEntriesList rows={rows} />
        </>
      )}
    </div>
  );
}
