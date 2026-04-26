import { Briefcase, Plus } from "lucide-react";
import { FilterTabs } from "@/components/app/filter-tabs";
import { Button } from "@/components/ui/button";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { listContactsForSelect } from "@/features/contacts/queries";
import { DealFormDialog } from "@/features/deals/components/deal-form-dialog";
import { DealsTable } from "@/features/deals/components/deals-table";
import { STAGE_LABELS } from "@/features/deals/components/stage-badge";
import { listDeals } from "@/features/deals/queries";
import { DEAL_STAGES, type DealStage } from "@/features/deals/schemas";
import { SavedViewsMenu } from "@/features/saved-views/components/saved-views-menu";
import { listSavedViewsFor } from "@/features/saved-views/queries";
import { formatCents } from "@/lib/format";

const STAGE_SET = new Set<string>(DEAL_STAGES);
const isStage = (v: string | undefined): v is DealStage =>
  !!v && STAGE_SET.has(v);

export default async function DealsPage({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string }>;
}) {
  const params = await searchParams;
  const stage = isStage(params.stage) ? params.stage : null;

  const [allRows, filteredRows, companies, contacts, savedViews] =
    await Promise.all([
      listDeals(),
      stage ? listDeals({ stage }) : Promise.resolve(null),
      listCompaniesForSelect(),
      listContactsForSelect(),
      listSavedViewsFor("deal"),
    ]);

  const rows = filteredRows ?? allRows;

  const counts = DEAL_STAGES.reduce<Record<DealStage, number>>(
    (acc, s) => {
      acc[s] = allRows.filter(({ deal }) => deal.stage === s).length;
      return acc;
    },
    { new: 0, qualified: 0, proposal: 0, won: 0, lost: 0 },
  );

  const totalCents = rows.reduce(
    (sum, { deal }) => sum + deal.valueCents,
    0n,
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Deals</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {rows.length} {rows.length === 1 ? "deal" : "deals"} ·{" "}
            <span className="font-mono tabular-nums">
              {formatCents(totalCents)}
            </span>{" "}
            {stage ? `in ${STAGE_LABELS[stage]}` : "total pipeline"}
          </p>
        </div>
        <DealFormDialog
          mode="create"
          companies={companies}
          contacts={contacts}
        >
          <Button>
            <Plus className="size-4" />
            New deal
          </Button>
        </DealFormDialog>
      </div>

      {allRows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterTabs
            active={stage}
            items={[
              {
                value: null,
                label: "All",
                href: "/deals",
                count: allRows.length,
              },
              ...DEAL_STAGES.map((s) => ({
                value: s,
                label: STAGE_LABELS[s],
                href: `/deals?stage=${s}`,
                count: counts[s],
              })),
            ]}
          />
          <SavedViewsMenu
            entity="deal"
            basePath="/deals"
            views={savedViews}
          />
        </div>
      )}

      {allRows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-16 text-center">
          <div className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-full">
            <Briefcase className="size-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-medium">No deals yet</h2>
            <p className="text-muted-foreground text-sm">
              Track opportunities through your sales pipeline.
            </p>
          </div>
          <DealFormDialog
            mode="create"
            companies={companies}
            contacts={contacts}
          >
            <Button variant="outline">
              <Plus className="size-4" />
              Add your first deal
            </Button>
          </DealFormDialog>
        </div>
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed py-12 text-center text-sm">
          No deals in this stage.
        </p>
      ) : (
        <DealsTable rows={rows} companies={companies} contacts={contacts} />
      )}
    </div>
  );
}
