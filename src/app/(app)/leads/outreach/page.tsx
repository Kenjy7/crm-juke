import { Ban, BarChart3, Clock, Inbox, ListTodo, Radar, Send } from "lucide-react";
import Link from "next/link";
import { EmptyState, EmptyStateInline } from "@/components/app/empty-state";
import { FilterTabs, type FilterTab } from "@/components/app/filter-tabs";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ScoreBadge } from "@/features/outreach/components/score-badge";
import { MAX_FOLLOW_UPS } from "@/features/outreach/follow-up";
import {
  countOutreachByTab,
  countOutreachTasksDue,
  countUnmatched,
  getQueueStatus,
  listOutreach,
  OUTREACH_TAB_LABELS,
  OUTREACH_TABS,
  type OutreachTab,
} from "@/features/outreach/queries";
import {
  OUTREACH_STATUS_LABELS,
  SECTOR_LABELS,
  type Sector,
} from "@/features/outreach/schemas";

const dateFormatter = new Intl.DateTimeFormat("nl-BE", { day: "2-digit", month: "short" });

const TAB_EMPTY: Record<OutreachTab, string> = {
  to_send: "No drafts waiting for your approval.",
  queued: "No approved mails waiting to go out.",
  follow_up: "No follow-ups due today.",
  researched: "Nothing researched without a draft.",
  waiting: "No mails waiting for an answer.",
  replied: "No replies yet.",
  closed: "Nothing closed yet.",
};

export default async function OutreachPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const params = await searchParams;
  const tab: OutreachTab = OUTREACH_TABS.find((t) => t === params.tab) ?? "to_send";
  const [rows, counts, queue, unmatched, tasksDue] = await Promise.all([
    listOutreach(tab),
    countOutreachByTab(),
    getQueueStatus(),
    countUnmatched(),
    countOutreachTasksDue(),
  ]);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const tabs: FilterTab[] = OUTREACH_TABS.map((t) => ({
    value: t,
    label: OUTREACH_TAB_LABELS[t],
    href: t === "to_send" ? "/leads/outreach" : `/leads/outreach?tab=${t}`,
    count: counts[t],
  }));

  const headerActions = (
    <>
      <Button variant={tasksDue > 0 ? "default" : "outline"} size="sm" render={<Link href="/leads/outreach/tasks" />}>
        <ListTodo className="size-4" />
        Tasks{tasksDue > 0 ? ` (${tasksDue} due)` : ""}
      </Button>
      {unmatched > 0 && (
        <Button variant="outline" size="sm" render={<Link href="/leads/outreach/unmatched" />}>
          <Inbox className="size-4" />
          Unmatched answers ({unmatched})
        </Button>
      )}
      <Button variant="outline" size="sm" render={<Link href="/leads/outreach/stats" />}>
        <BarChart3 className="size-4" />
        Stats
      </Button>
      <Button variant="outline" size="sm" render={<Link href="/leads/outreach/exclusions" />}>
        <Ban className="size-4" />
        Exclusions
      </Button>
      <Button variant="outline" size="sm" render={<Link href="/leads/prospects" />}>
        <Radar className="size-4" />
        Prospects
      </Button>
    </>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Leads"
        title="Outreach"
        description="Research a prospect, let the AI find the angle, approve the mail. Nothing goes out without your approval, and follow-ups stop as soon as someone answers."
        actions={headerActions}
      />

      {total === 0 ? (
        <EmptyState
          icon={Send}
          title="No outreach yet"
          description="Open a prospect and choose “Prepare outreach”. The CRM reads their website, KBO and Google data, scores the fit and writes a first mail you can build on."
          action={
            <Button render={<Link href="/leads/prospects" />}>
              <Radar className="size-4" />
              Go to prospects
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          <FilterTabs items={tabs} active={tab} />
          {(tab === "queued" || tab === "to_send") && (
            <p className="text-muted-foreground inline-flex items-center gap-1.5 text-sm">
              <Clock className="size-4" />
              {queue.note} Mails go out on workdays between 8:30 and 17:00, 2 to 8 minutes apart.
            </p>
          )}
          {rows.length === 0 ? (
            <EmptyStateInline title={TAB_EMPTY[tab]} />
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Business</TableHead>
                    <TableHead>Fit</TableHead>
                    <TableHead className="hidden md:table-cell">Angle</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rows.map((r) => (
                    <TableRow key={r.id} className="relative">
                      <TableCell className="max-w-64">
                        <Link
                          href={`/leads/outreach/${r.prospectId}`}
                          className="font-medium after:absolute after:inset-0 hover:underline"
                        >
                          {r.name}
                        </Link>
                        <div className="text-muted-foreground truncate text-xs">
                          {[r.sector ? SECTOR_LABELS[r.sector as Sector] : r.category, r.city]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                      </TableCell>
                      <TableCell>
                        <ScoreBadge score={r.score} />
                      </TableCell>
                      <TableCell className="hidden max-w-md whitespace-normal md:table-cell">
                        <span className="text-muted-foreground line-clamp-2 text-sm">
                          {r.subject ?? r.hook ?? "—"}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap">
                        <StatusCell row={r} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StatusCell({ row }: { row: Awaited<ReturnType<typeof listOutreach>>[number] }) {
  const label = OUTREACH_STATUS_LABELS[row.status];
  if (row.status === "draft_ready") {
    if (row.sequenceStatus === "answered") {
      return <span className="font-medium text-sky-700 dark:text-sky-400">Reply to approve</span>;
    }
    return <>{row.step === 0 ? "First mail" : `Follow-up ${row.step}`} to approve</>;
  }
  if (row.status === "replied" && row.sequenceStatus === "paused") {
    return <span className="font-medium text-sky-700 dark:text-sky-400">Answer to review</span>;
  }
  if (row.status === "queued") {
    if (row.sequenceStatus === "answered") return <>Reply queued</>;
    return <>{row.step === 0 ? "First mail" : `Follow-up ${row.step}`} queued</>;
  }
  if (row.status === "sent" && row.lastSentAt) {
    const due = row.nextActionAt && row.step <= MAX_FOLLOW_UPS ? row.nextActionAt : null;
    return (
      <div className="flex flex-col">
        <span>
          {row.step === 1 ? "Mailed" : `Follow-up ${row.step - 1} sent`} {dateFormatter.format(row.lastSentAt)}
        </span>
        {due && (
          <span className="text-muted-foreground text-xs">
            Follow-up {due <= new Date() ? "due" : `on ${dateFormatter.format(due)}`}
          </span>
        )}
      </div>
    );
  }
  return <>{label}</>;
}
