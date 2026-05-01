import { Receipt, Plus } from "lucide-react";
import Link from "next/link";
import { EmptyState, EmptyStateInline } from "@/components/app/empty-state";
import { FilterTabs } from "@/components/app/filter-tabs";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { InvoicesTable } from "@/features/invoices/components/invoices-table";
import { INVOICE_STATUS_LABELS } from "@/features/invoices/components/status-badge";
import { listInvoices } from "@/features/invoices/queries";
import {
  INVOICE_STATUSES,
  type InvoiceStatus,
} from "@/features/invoices/schemas";
import { SavedViewsMenu } from "@/features/saved-views/components/saved-views-menu";
import { listSavedViewsFor } from "@/features/saved-views/queries";
import { formatCents } from "@/lib/format";

const STATUS_SET = new Set<string>(INVOICE_STATUSES);
const isStatus = (v: string | undefined): v is InvoiceStatus =>
  !!v && STATUS_SET.has(v);

function isOverdueRow(r: { status: InvoiceStatus; dueDate: string }): boolean {
  if (r.status !== "sent") return false;
  if (!r.dueDate) return false;
  const due = new Date(r.dueDate + "T00:00:00");
  return due.getTime() < Date.now();
}

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const params = await searchParams;
  const status = isStatus(params.status) ? params.status : null;

  const [all, savedViews] = await Promise.all([
    listInvoices(),
    listSavedViewsFor("invoice"),
  ]);

  // Treat sent + past-due as "overdue" virtually for filter purposes.
  const filtered = status
    ? status === "overdue"
      ? all.filter(isOverdueRow)
      : all.filter((r) => r.status === status && !isOverdueRow(r))
    : all;

  const counts = INVOICE_STATUSES.reduce<Record<InvoiceStatus, number>>(
    (acc, s) => {
      if (s === "overdue") {
        acc[s] = all.filter(isOverdueRow).length;
      } else {
        acc[s] = all.filter((r) => r.status === s && !isOverdueRow(r)).length;
      }
      return acc;
    },
    { draft: 0, sent: 0, paid: 0, overdue: 0, cancelled: 0 },
  );

  const headlineCents = filtered.reduce((sum, r) => sum + r.totalCents, 0n);
  const currencyCounts = new Map<string, number>();
  for (const r of filtered) {
    currencyCounts.set(r.currency, (currencyCounts.get(r.currency) ?? 0) + 1);
  }
  const headlineCurrency =
    [...currencyCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "EUR";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Invoices"
        description={
          <>
            {filtered.length} {filtered.length === 1 ? "invoice" : "invoices"}
            {filtered.length > 0 && (
              <>
                {" · "}
                <span className="font-mono tabular-nums">
                  {formatCents(headlineCents, headlineCurrency)}
                </span>
                {status ? ` ${INVOICE_STATUS_LABELS[status]}` : " total"}
              </>
            )}
          </>
        }
        actions={
          <Button render={<Link href="/invoices/new" />}>
            <Plus className="size-4" />
            New invoice
          </Button>
        }
      />

      {all.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterTabs
            active={status}
            items={[
              {
                value: null,
                label: "All",
                href: "/invoices",
                count: all.length,
              },
              ...INVOICE_STATUSES.map((s) => ({
                value: s,
                label: INVOICE_STATUS_LABELS[s],
                href: `/invoices?status=${s}`,
                count: counts[s],
              })),
            ]}
          />
          <SavedViewsMenu
            entity="invoice"
            basePath="/invoices"
            views={savedViews}
          />
        </div>
      )}

      {all.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No invoices yet"
          description="Bill customers — convert an accepted quote or start fresh."
          action={
            <Button variant="outline" render={<Link href="/invoices/new" />}>
              <Plus className="size-4" />
              Create your first invoice
            </Button>
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyStateInline title="No invoices in this status." />
      ) : (
        <InvoicesTable rows={filtered} />
      )}
    </div>
  );
}
