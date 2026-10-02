import { KanbanSquare, List, Plus, Radar, UserPlus, Send } from "lucide-react";
import Link from "next/link";
import { EmptyState, EmptyStateInline } from "@/components/app/empty-state";
import { FilterTabs, type FilterTab } from "@/components/app/filter-tabs";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { LeadsBoard } from "@/features/leads/components/leads-board";
import { LeadsFilter } from "@/features/leads/components/leads-filter";
import { LeadsTable } from "@/features/leads/components/leads-table";
import { NewLeadDialog } from "@/features/leads/components/new-lead-dialog";
import {
  countLeadsByStatus,
  listFormsWithLeads,
  listLeadSources,
  listLeads,
} from "@/features/leads/queries";
import {
  LEAD_STATUS_LABELS,
  LEAD_STATUSES,
  type LeadStatus,
} from "@/features/leads/schemas";

type SearchParams = {
  status?: string;
  source?: string;
  form?: string;
  view?: string;
};

function buildHref(params: SearchParams, patch: SearchParams) {
  const merged = { ...params, ...patch };
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value) qs.set(key, value);
  }
  const s = qs.toString();
  return s ? `/leads?${s}` : "/leads";
}

export default async function LeadsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const params = await searchParams;
  const status = LEAD_STATUSES.find((s) => s === params.status) ?? null;
  const source = params.source || undefined;
  const formId = params.form || undefined;
  // The board shows every status side by side, so a status filter only
  // makes sense in list view — tabs switch the view along with it.
  const view = params.view === "list" || status ? "list" : "board";

  const [rows, counts, sources, forms, companies] = await Promise.all([
    listLeads({ status: status ?? undefined, source, formId }),
    countLeadsByStatus(),
    listLeadSources(),
    listFormsWithLeads(),
    listCompaniesForSelect(),
  ]);

  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);

  const tabs: FilterTab[] = [
    {
      value: null,
      label: "All",
      href: buildHref(params, { status: undefined, view: params.view }),
      count: total,
    },
    ...LEAD_STATUSES.map((s: LeadStatus) => ({
      value: s,
      label: LEAD_STATUS_LABELS[s],
      href: buildHref(params, { status: s, view: "list" }),
      count: counts[s] ?? 0,
    })),
  ];

  const filtered = Boolean(status || source || formId);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Leads"
        description={`${total} ${
          total === 1 ? "lead" : "leads"
        } in follow-up. Convert them to a deal once they qualify.`}
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              render={<Link href="/leads/prospects" />}
            >
              <Radar className="size-4" />
              Prospects
            </Button>
            <Button
              variant="outline"
              size="sm"
              render={<Link href="/leads/outreach" />}
            >
              <Send className="size-4" />
              Outreach
            </Button>
            <Button
              variant="outline"
              size="sm"
              render={
                <Link
                  href={buildHref(params, {
                    status: undefined,
                    view: view === "board" ? "list" : "board",
                  })}
                />
              }
            >
              {view === "board" ? (
                <>
                  <List className="size-4" />
                  List
                </>
              ) : (
                <>
                  <KanbanSquare className="size-4" />
                  Board
                </>
              )}
            </Button>
            <NewLeadDialog companies={companies}>
              <Button>
                <Plus className="size-4" />
                New lead
              </Button>
            </NewLeadDialog>
          </>
        }
      />

      {total > 0 && (
        <div className="flex flex-col gap-3">
          <FilterTabs items={tabs} active={status} />
          <LeadsFilter sources={sources} forms={forms} />
        </div>
      )}

      {total === 0 ? (
        <EmptyState
          icon={UserPlus}
          title="No leads yet"
          description="Leads arrive through your web forms, or you can add one by hand. They stay here until you convert them to a deal."
          action={
            <NewLeadDialog companies={companies}>
              <Button variant="outline">
                <Plus className="size-4" />
                Add your first lead
              </Button>
            </NewLeadDialog>
          }
        />
      ) : rows.length === 0 ? (
        <EmptyStateInline
          title="No leads match these filters."
          description={filtered ? "Try clearing the filters." : undefined}
        />
      ) : view === "board" ? (
        <LeadsBoard rows={rows} />
      ) : (
        <LeadsTable rows={rows} />
      )}
    </div>
  );
}
