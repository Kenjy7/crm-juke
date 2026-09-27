import { LifeBuoy, Plus } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { FilterTabs } from "@/components/app/filter-tabs";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { listContactsForSelect } from "@/features/contacts/queries";
import { listDealsForSelect } from "@/features/deals/queries";
import { listMembersForSelect } from "@/features/members/queries";
import { TicketFormDialog } from "@/features/tickets/components/ticket-form-dialog";
import { TicketsTable } from "@/features/tickets/components/tickets-table";
import {
  countTicketsByStatus,
  listTickets,
  type TicketStatusFilter,
} from "@/features/tickets/queries";
import { requireWorkspace } from "@/lib/auth";

const STATUS_VALUES: TicketStatusFilter[] = [
  "unresolved",
  "open",
  "pending",
  "resolved",
  "closed",
  "all",
];

const isStatus = (v: string | undefined): v is TicketStatusFilter =>
  STATUS_VALUES.includes(v as TicketStatusFilter);

function hrefFor(status: TicketStatusFilter, mine: boolean) {
  const params = new URLSearchParams();
  if (status !== "unresolved") params.set("status", status);
  if (mine) params.set("assignee", "me");
  const qs = params.toString();
  return qs ? `/tickets?${qs}` : "/tickets";
}

export default async function TicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; assignee?: string }>;
}) {
  const params = await searchParams;
  const status: TicketStatusFilter = isStatus(params.status)
    ? params.status
    : "unresolved";

  const { userId } = await requireWorkspace();
  const mine = params.assignee === "me";

  const [counts, rows, companies, contacts, deals, members] = await Promise.all(
    [
      countTicketsByStatus(),
      listTickets({ status, assigneeId: mine ? userId : undefined }),
      listCompaniesForSelect(),
      listContactsForSelect(),
      listDealsForSelect(),
      listMembersForSelect(),
    ],
  );

  const total = counts.open + counts.pending + counts.resolved + counts.closed;
  const unresolved = counts.open + counts.pending;
  const memberLabels = Object.fromEntries(members.map((m) => [m.id, m.label]));

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Tickets"
        description={
          total === 0
            ? "Track customer questions and complaints from first report to resolution."
            : `${unresolved} waiting · ${total} total`
        }
        actions={
          <TicketFormDialog
            mode="create"
            companies={companies}
            contacts={contacts}
            deals={deals}
            members={members}
          >
            <Button>
              <Plus className="size-4" />
              New ticket
            </Button>
          </TicketFormDialog>
        }
      />

      {total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterTabs
            active={status}
            items={[
              {
                value: "unresolved",
                label: "Needs action",
                href: hrefFor("unresolved", mine),
                count: unresolved,
              },
              {
                value: "open",
                label: "Open",
                href: hrefFor("open", mine),
                count: counts.open,
              },
              {
                value: "pending",
                label: "Waiting on customer",
                href: hrefFor("pending", mine),
                count: counts.pending,
              },
              {
                value: "resolved",
                label: "Resolved",
                href: hrefFor("resolved", mine),
                count: counts.resolved,
              },
              {
                value: "closed",
                label: "Closed",
                href: hrefFor("closed", mine),
                count: counts.closed,
              },
              {
                value: "all",
                label: "All",
                href: hrefFor("all", mine),
                count: total,
              },
            ]}
          />
          <Button
            variant={mine ? "secondary" : "ghost"}
            size="sm"
            render={<Link href={hrefFor(status, !mine)} />}
          >
            Assigned to me
          </Button>
        </div>
      )}

      {total === 0 ? (
        <EmptyState
          icon={LifeBuoy}
          title="No tickets yet"
          description="Raise a ticket for a customer question or complaint, or turn a message from your Inbox into one."
          action={
            <TicketFormDialog
              mode="create"
              companies={companies}
              contacts={contacts}
              deals={deals}
              members={members}
            >
              <Button variant="outline">
                <Plus className="size-4" />
                Create your first ticket
              </Button>
            </TicketFormDialog>
          }
        />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed py-12 text-center text-sm">
          No tickets match this filter.
        </p>
      ) : (
        <TicketsTable rows={rows} memberLabels={memberLabels} />
      )}
    </div>
  );
}
