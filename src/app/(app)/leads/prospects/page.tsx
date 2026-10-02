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
import { WarmCheckButton } from "@/features/prospects/components/warm-check-button";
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

// "warm" is a view on the prospects to review, not a status of its own.
type View = ProspectStatus | "warm";

export default async function ProspectsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; sort?: string }>;
}) {
  const params = await searchParams;
  const view: View =
    params.status === "warm"
      ? "warm"
      : (PROSPECT_STATUSES.find((s) => s === params.status) ?? "new");
  const status: ProspectStatus = view === "warm" ? "new" : view;
  const sortByNewest = params.sort === "newest";

  const [searches, listed, counts] = await Promise.all([
    listProspectSearches(),
    listProspects({ status, warmOnly: view === "warm" }),
    countProspectsByStatus(),
  ]);
  const learning = await getProspectLearning(
    status === "new" ? listed : [],
    searches,
  );
  const fits = Object.fromEntries(learning.fits);
  // Warmest first (the list comes sorted that way), then the unchecked
  // ones by learned fit, so the review starts with the likeliest leads.
  const rows =
    status !== "new"
      ? listed
      : sortByNewest
        ? [...listed].sort((a, b) => b.prospect.createdAt.getTime() - a.prospect.createdAt.getTime())
        : [...listed].sort(
            (a, b) =>
              (b.prospect.warmth ?? -1) - (a.prospect.warmth ?? -1) ||
              (fits[b.prospect.id]?.score ?? -1) - (fits[a.prospect.id]?.score ?? -1),
          );

  const configured = {
    google_places: isGooglePlacesConfigured(),
    kbo: isKboConfigured(),
  };

  const totalProspects = Object.values(counts).reduce((sum, n) => sum + n, 0);
  // Prospects can exist without a saved search (added through research),
  // so only show the onboarding state when there is nothing at all.
  const isEmpty = searches.length === 0 && totalProspects === 0;

  const tabs: FilterTab[] = [
    { value: "new", label: STATUS_LABELS.new, href: "/leads/prospects", count: counts.new ?? 0 },
    { value: "warm", label: "Warm", href: "/leads/prospects?status=warm", count: counts.warm ?? 0 },
    ...(["added", "dismissed"] as const).map((s) => ({
      value: s,
      label: STATUS_LABELS[s],
      href: `/leads/prospects?status=${s}`,
      count: counts[s] ?? 0,
    })),
  ];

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
        actions={
          isEmpty ? undefined : (
            <>
              <WarmCheckButton />
              {newSearch}
            </>
          )
        }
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
              <FilterTabs items={tabs} active={view} />
              {status === "new" && rows.length > 1 && (
                <p className="text-muted-foreground text-xs">
                  Sorted by{" "}
                  {sortByNewest ? (
                    <>
                      newest ·{" "}
                      <Link
                        href={view === "warm" ? "/leads/prospects?status=warm" : "/leads/prospects"}
                        className="underline"
                      >
                        sort by warmth
                      </Link>
                    </>
                  ) : (
                    <>
                      warmth ·{" "}
                      <Link
                        href={`/leads/prospects?${view === "warm" ? "status=warm&" : ""}sort=newest`}
                        className="underline"
                      >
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
                  view === "warm"
                    ? "No warm prospects yet."
                    : status === "new"
                      ? "Nothing to review right now."
                      : `No ${STATUS_LABELS[status].toLowerCase()} prospects.`
                }
                description={
                  view === "warm"
                    ? "The warm check researches new prospects every hour, or run it now."
                    : status === "new"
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
