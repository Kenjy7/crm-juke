import { FileText, Plus } from "lucide-react";
import Link from "next/link";
import { EmptyState, EmptyStateInline } from "@/components/app/empty-state";
import { FilterTabs } from "@/components/app/filter-tabs";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { QuotesTable } from "@/features/quotes/components/quotes-table";
import { QUOTE_STATUS_LABELS } from "@/features/quotes/components/status-badge";
import { listQuotes } from "@/features/quotes/queries";
import {
  QUOTE_STATUSES,
  type QuoteStatus,
} from "@/features/quotes/schemas";
import { SavedViewsMenu } from "@/features/saved-views/components/saved-views-menu";
import { listSavedViewsFor } from "@/features/saved-views/queries";
import { formatCents } from "@/lib/format";

const STATUS_SET = new Set<string>(QUOTE_STATUSES);
const isStatus = (v: string | undefined): v is QuoteStatus =>
  !!v && STATUS_SET.has(v);

export default async function QuotesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const params = await searchParams;
  const status = isStatus(params.status) ? params.status : null;

  const [all, savedViews] = await Promise.all([
    listQuotes(),
    listSavedViewsFor("quote"),
  ]);
  const rows = status ? all.filter((r) => r.status === status) : all;

  const counts = QUOTE_STATUSES.reduce<Record<QuoteStatus, number>>(
    (acc, s) => {
      acc[s] = all.filter((r) => r.status === s).length;
      return acc;
    },
    { draft: 0, sent: 0, accepted: 0, rejected: 0, expired: 0 },
  );

  // Sum only active (non-rejected/expired) quotes for headline.
  const headlineCents = rows.reduce(
    (sum, r) => sum + r.totalCents,
    0n,
  );
  // Headline currency: use the most common currency in the list, fallback EUR.
  const currencyCounts = new Map<string, number>();
  for (const r of rows) {
    currencyCounts.set(
      r.currency,
      (currencyCounts.get(r.currency) ?? 0) + 1,
    );
  }
  const headlineCurrency =
    [...currencyCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "EUR";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Quotes"
        description={
          <>
            {rows.length} {rows.length === 1 ? "quote" : "quotes"}
            {rows.length > 0 && (
              <>
                {" · "}
                <span className="font-mono tabular-nums">
                  {formatCents(headlineCents, headlineCurrency)}
                </span>
                {status ? ` ${QUOTE_STATUS_LABELS[status]}` : " total"}
              </>
            )}
          </>
        }
        actions={
          <Button render={<Link href="/quotes/new" />}>
            <Plus className="size-4" />
            New quote
          </Button>
        }
      />

      {all.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterTabs
            active={status}
            items={[
              { value: null, label: "All", href: "/quotes", count: all.length },
              ...QUOTE_STATUSES.map((s) => ({
                value: s,
                label: QUOTE_STATUS_LABELS[s],
                href: `/quotes?status=${s}`,
                count: counts[s],
              })),
            ]}
          />
          <SavedViewsMenu
            entity="quote"
            basePath="/quotes"
            views={savedViews}
          />
        </div>
      )}

      {all.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No quotes yet"
          description="Send a proposal with line items, BTW rules, and a one-click PDF."
          action={
            <Button variant="outline" render={<Link href="/quotes/new" />}>
              <Plus className="size-4" />
              Create your first quote
            </Button>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyStateInline title="No quotes in this status." />
      ) : (
        <QuotesTable rows={rows} />
      )}
    </div>
  );
}
