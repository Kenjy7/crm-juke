import { Plus, Radar } from "lucide-react";
import Link from "next/link";
import { EmptyState, EmptyStateInline } from "@/components/app/empty-state";
import { FilterTabs, type FilterTab } from "@/components/app/filter-tabs";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { LearningPanel } from "@/features/prospects/components/learning-panel";
import { ProspectsTable } from "@/features/prospects/components/prospects-table";
import { SearchDialog } from "@/features/prospects/components/search-dialog";
import { SearchesList } from "@/features/prospects/components/searches-list";
import {
  countProspectsByStatus,
  getProspectLearning,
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
  searchParams: Promise<{ status?: string; sort?: string }>;
}) {
  const params = await searchParams;
  const status: ProspectStatus =
    PROSPECT_STATUSES.find((s) => s === params.status) ?? "new";
  const sortByNewest = params.sort === "newest";

  const [searches, listed, counts] = await Promise.all([
    listProspectSearches(),
    listProspects({ status }),
    countProspectsByStatus(),
  ]);
  const learning = await getProspectLearning(
    status === "new" ? listed : [],
    searches,
  );
  const fits = Object.fromEntries(learning.fits);
  // Best fit first, so the review starts with the likeliest leads.
  const rows =
    status === "new" && learning.ready && !sortByNewest
      ? [...listed].sort(
          (a, b) =>
            (fits[b.prospect.id]?.score ?? -1) - (fits[a.prospect.id]?.score ?? -1),
        )
      : listed;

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
          <LearningPanel learning={learning} />
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <FilterTabs items={tabs} active={status} />
              {status === "new" && learning.ready && rows.length > 1 && (
                <p className="text-muted-foreground text-xs">
                  Sorted by{" "}
                  {sortByNewest ? (
                    <>
                      newest ·{" "}
                      <Link href="/leads/prospects" className="underline">
                        sort by best fit
                      </Link>
                    </>
                  ) : (
                    <>
                      best fit ·{" "}
                      <Link href="/leads/prospects?sort=newest" className="underline">
                        sort by newest
                      </Link>
                    </>
                  )}
                </p>
              )}
            </div>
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
              <ProspectsTable
                rows={rows}
                reviewable={status === "new"}
                fits={learning.ready ? fits : undefined}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
