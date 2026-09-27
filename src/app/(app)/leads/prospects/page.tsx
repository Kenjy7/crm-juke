import { Plus, Radar } from "lucide-react";
import { EmptyState, EmptyStateInline } from "@/components/app/empty-state";
import { FilterTabs, type FilterTab } from "@/components/app/filter-tabs";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { ProspectsTable } from "@/features/prospects/components/prospects-table";
import { SearchDialog } from "@/features/prospects/components/search-dialog";
import { SearchesList } from "@/features/prospects/components/searches-list";
import {
  countProspectsByStatus,
  listProspectSearches,
  listProspects,
} from "@/features/prospects/queries";
import {
  PROSPECT_STATUSES,
  type ProspectStatus,
} from "@/features/prospects/schemas";
import { isGooglePlacesConfigured } from "@/features/prospects/sources/google-places";
import { isKboConfigured } from "@/features/prospects/sources/kbo";

const STATUS_LABELS: Record<ProspectStatus, string> = {
  new: "To review",
  added: "Added",
  dismissed: "Dismissed",
};

export default async function ProspectsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const params = await searchParams;
  const status: ProspectStatus =
    PROSPECT_STATUSES.find((s) => s === params.status) ?? "new";

  const [searches, rows, counts] = await Promise.all([
    listProspectSearches(),
    listProspects({ status }),
    countProspectsByStatus(),
  ]);

  const configured = {
    google_places: isGooglePlacesConfigured(),
    kbo: isKboConfigured(),
  };

  const totalProspects = Object.values(counts).reduce((sum, n) => sum + n, 0);
  // Prospects can exist without a saved search (added through research),
  // so only show the onboarding state when there is nothing at all.
  const isEmpty = searches.length === 0 && totalProspects === 0;

  const tabs: FilterTab[] = PROSPECT_STATUSES.map((s) => ({
    value: s,
    label: STATUS_LABELS[s],
    href: s === "new" ? "/leads/prospects" : `/leads/prospects?status=${s}`,
    count: counts[s] ?? 0,
  }));

  const newSearch = (
    <SearchDialog configured={configured}>
      <Button>
        <Plus className="size-4" />
        New search
      </Button>
    </SearchDialog>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Leads"
        title="Prospects"
        description="Businesses found on Google Maps and in the KBO. Review them here — only the ones you add become leads."
        actions={isEmpty ? undefined : newSearch}
      />

      {isEmpty ? (
        <EmptyState
          icon={Radar}
          title="No prospect searches yet"
          description="Save a search — e.g. hairdressers in Ghent on Google Maps, or companies started in the last 90 days in your postal codes from the KBO — and it runs every week."
          action={newSearch}
        />
      ) : (
        <>
          {searches.length > 0 && (
            <SearchesList searches={searches} configured={configured} />
          )}
          <div className="flex flex-col gap-3">
            <FilterTabs items={tabs} active={status} />
            {rows.length === 0 ? (
              <EmptyStateInline
                title={
                  status === "new"
                    ? "Nothing to review right now."
                    : `No ${STATUS_LABELS[status].toLowerCase()} prospects.`
                }
                description={
                  status === "new"
                    ? "Run a search, or wait for the weekly run."
                    : undefined
                }
              />
            ) : (
              <ProspectsTable rows={rows} reviewable={status === "new"} />
            )}
          </div>
        </>
      )}
    </div>
  );
}
