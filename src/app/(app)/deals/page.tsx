import { Briefcase, Plus } from "lucide-react";
import { EmptyState, EmptyStateInline } from "@/components/app/empty-state";
import { FilterTabs } from "@/components/app/filter-tabs";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { listContactsForSelect } from "@/features/contacts/queries";
import { listDefinitionsFor } from "@/features/custom-fields/queries";
import { DealFormDialog } from "@/features/deals/components/deal-form-dialog";
import { DealsTable } from "@/features/deals/components/deals-table";
import { STAGE_LABELS } from "@/features/deals/components/stage-badge";
import { listDeals } from "@/features/deals/queries";
import { listMembersForSelect } from "@/features/members/queries";
import { DEAL_STAGES, type DealStage } from "@/features/deals/schemas";
import { SavedViewsMenu } from "@/features/saved-views/components/saved-views-menu";
import { listSavedViewsFor } from "@/features/saved-views/queries";
import { TagFilter } from "@/features/tags/components/tag-filter";
import { getAllTagsByEntity, listTags } from "@/features/tags/queries";
import { formatCents } from "@/lib/format";

const STAGE_SET = new Set<string>(DEAL_STAGES);
const isStage = (v: string | undefined): v is DealStage =>
  !!v && STAGE_SET.has(v);

function parseTagIds(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^[0-9a-f-]{36}$/i.test(s));
}

export default async function DealsPage({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string; tags?: string }>;
}) {
  const params = await searchParams;
  const stage = isStage(params.stage) ? params.stage : null;
  const tagIds = parseTagIds(params.tags);
  const hasTagFilter = tagIds.length > 0;

  const [
    allRows,
    filteredRows,
    companies,
    contacts,
    savedViews,
    allTags,
    customFieldDefinitions,
    tagsByDeal,
    members,
  ] = await Promise.all([
    listDeals(),
    stage || hasTagFilter
      ? listDeals({
          stage: stage ?? undefined,
          tagIds: hasTagFilter ? tagIds : undefined,
        })
      : Promise.resolve(null),
    listCompaniesForSelect(),
    listContactsForSelect(),
    listSavedViewsFor("deal"),
    listTags(),
    listDefinitionsFor("deal"),
    getAllTagsByEntity("deal"),
    listMembersForSelect(),
  ]);

  const rows = filteredRows ?? allRows;

  const counts = DEAL_STAGES.reduce<Record<DealStage, number>>(
    (acc, s) => {
      acc[s] = allRows.filter(({ deal }) => deal.stage === s).length;
      return acc;
    },
    { new: 0, qualified: 0, proposal: 0, won: 0, lost: 0 },
  );

  const totalCents = rows.reduce((sum, { deal }) => sum + deal.valueCents, 0n);

  const tagSuffix = hasTagFilter ? `?tags=${tagIds.join(",")}` : "";

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Deals"
        description={
          <>
            {rows.length} {rows.length === 1 ? "deal" : "deals"} ·{" "}
            <span className="font-mono tabular-nums">
              {formatCents(totalCents)}
            </span>{" "}
            {stage ? `in ${STAGE_LABELS[stage]}` : "total pipeline"}
          </>
        }
        actions={
          <DealFormDialog
            mode="create"
            companies={companies}
            contacts={contacts}
            members={members}
            customFieldDefinitions={customFieldDefinitions}
          >
            <Button>
              <Plus className="size-4" />
              New deal
            </Button>
          </DealFormDialog>
        }
      />

      {allRows.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterTabs
            active={stage}
            items={[
              {
                value: null,
                label: "All",
                href: `/deals${tagSuffix}`,
                count: allRows.length,
              },
              ...DEAL_STAGES.map((s) => ({
                value: s,
                label: STAGE_LABELS[s],
                href: `/deals?stage=${s}${
                  hasTagFilter ? `&tags=${tagIds.join(",")}` : ""
                }`,
                count: counts[s],
              })),
            ]}
          />
          <SavedViewsMenu entity="deal" basePath="/deals" views={savedViews} />
        </div>
      )}

      {allTags.length > 0 && <TagFilter tags={allTags} selectedIds={tagIds} />}

      {allRows.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No deals yet"
          description="Track opportunities through your sales pipeline."
          action={
            <DealFormDialog
              mode="create"
              companies={companies}
              contacts={contacts}
              members={members}
            >
              <Button variant="outline">
                <Plus className="size-4" />
                Add your first deal
              </Button>
            </DealFormDialog>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyStateInline
          title={
            hasTagFilter && stage
              ? "No deals match this filter."
              : hasTagFilter
                ? "No deals match these tags."
                : "No deals in this stage."
          }
        />
      ) : (
        <DealsTable
          rows={rows}
          companies={companies}
          contacts={contacts}
          members={members}
          tagsByDeal={tagsByDeal}
        />
      )}
    </div>
  );
}
