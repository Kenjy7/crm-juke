import { ArrowLeft, Mail, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActivityTimeline } from "@/features/activity/components/activity-timeline";
import { listActivitiesFor } from "@/features/activity/queries";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { listContactsForSelect } from "@/features/contacts/queries";
import { listDealsForSelect } from "@/features/deals/queries";
import { ArticleSearchPanel } from "@/features/kb/components/article-search-panel";
import { listMembersForSelect } from "@/features/members/queries";
import {
  TicketPriorityBadge,
  TicketStatusBadge,
} from "@/features/tickets/components/ticket-badges";
import { TicketControls } from "@/features/tickets/components/ticket-controls";
import { TicketConversation } from "@/features/tickets/components/ticket-conversation";
import { TicketFormDialog } from "@/features/tickets/components/ticket-form-dialog";
import { getTicket } from "@/features/tickets/queries";
import { formatDate, formatDateString } from "@/lib/format";

export default async function TicketDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const row = await getTicket(id);
  if (!row) notFound();

  const { ticket, messages } = row;
  const [companies, contacts, deals, members, activities] = await Promise.all([
    listCompaniesForSelect(),
    listContactsForSelect(),
    listDealsForSelect(),
    listMembersForSelect(),
    listActivitiesFor("ticket", ticket.id),
  ]);

  const contactName =
    [row.contactFirstName, row.contactLastName].filter(Boolean).join(" ") ||
    null;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 mb-2"
          render={<Link href="/tickets" />}
        >
          <ArrowLeft className="size-4" />
          All tickets
        </Button>
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-muted-foreground font-mono text-xs">
              Ticket #{ticket.number}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              {ticket.subject}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <TicketStatusBadge status={ticket.status} />
              <TicketPriorityBadge priority={ticket.priority} />
              <span className="text-muted-foreground text-xs">
                Raised {formatDate(ticket.createdAt)}
              </span>
            </div>
          </div>
          <TicketFormDialog
            mode="edit"
            ticket={ticket}
            companies={companies}
            contacts={contacts}
            deals={deals}
            members={members}
          >
            <Button variant="outline">
              <Pencil className="size-4" />
              Edit
            </Button>
          </TicketFormDialog>
        </div>
      </div>

      <TicketControls
        id={ticket.id}
        status={ticket.status}
        priority={ticket.priority}
        assigneeId={ticket.assigneeId}
        members={members}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          {ticket.description && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Description</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm whitespace-pre-wrap">
                  {ticket.description}
                </p>
              </CardContent>
            </Card>
          )}

          <TicketConversation
            ticketId={ticket.id}
            messages={messages}
            members={members}
            customerName={contactName}
          />
        </div>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <Detail label="Contact">
                {ticket.contactId && contactName ? (
                  <Link
                    href={`/contacts/${ticket.contactId}`}
                    className="hover:underline"
                  >
                    {contactName}
                  </Link>
                ) : (
                  "—"
                )}
              </Detail>
              <Detail label="Company">
                {ticket.companyId && row.companyName ? (
                  <Link
                    href={`/companies/${ticket.companyId}`}
                    className="hover:underline"
                  >
                    {row.companyName}
                  </Link>
                ) : (
                  "—"
                )}
              </Detail>
              <Detail label="Deal">
                {ticket.dealId && row.dealTitle ? (
                  <Link
                    href={`/deals/${ticket.dealId}`}
                    className="hover:underline"
                  >
                    {row.dealTitle}
                  </Link>
                ) : (
                  "—"
                )}
              </Detail>
              <Detail label="Due">
                {formatDateString(ticket.dueDate) ?? "—"}
              </Detail>
              <Detail label="First reply">
                {ticket.firstRepliedAt
                  ? formatDate(ticket.firstRepliedAt)
                  : "Not answered yet"}
              </Detail>
              <Detail label="Resolved">
                {ticket.resolvedAt ? formatDate(ticket.resolvedAt) : "—"}
              </Detail>
              {row.contactEmail && (
                <Detail label="Mail">
                  <a
                    href={`mailto:${row.contactEmail}`}
                    className="inline-flex items-center gap-1.5 hover:underline"
                  >
                    <Mail className="size-3.5" />
                    {row.contactEmail}
                  </a>
                </Detail>
              )}
            </CardContent>
          </Card>

          <ArticleSearchPanel />

          <ActivityTimeline activities={activities} />
        </div>
      </div>
    </div>
  );
}

function Detail({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className="min-w-0 truncate text-right">{children}</span>
    </div>
  );
}
