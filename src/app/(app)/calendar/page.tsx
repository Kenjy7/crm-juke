import { CalendarDays, Download, Plus } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { listContactsForSelect } from "@/features/contacts/queries";
import { listDealsForSelect } from "@/features/deals/queries";
import { MeetingFormDialog } from "@/features/meetings/components/meeting-form-dialog";
import { listMeetings } from "@/features/meetings/queries";

function fmtRange(start: Date, end: Date, allDay: boolean): string {
  const dateOpts: Intl.DateTimeFormatOptions = {
    weekday: "short",
    month: "short",
    day: "numeric",
  };
  const timeOpts: Intl.DateTimeFormatOptions = {
    hour: "2-digit",
    minute: "2-digit",
  };
  const datePart = start.toLocaleDateString("en-GB", dateOpts);
  if (allDay) return `${datePart} · all day`;
  const startTime = start.toLocaleTimeString("en-GB", timeOpts);
  const endTime = end.toLocaleTimeString("en-GB", timeOpts);
  return `${datePart} · ${startTime}–${endTime}`;
}

export default async function CalendarPage() {
  const [meetings, companies, contacts, deals] = await Promise.all([
    listMeetings(),
    listCompaniesForSelect(),
    listContactsForSelect(),
    listDealsForSelect(),
  ]);

  const now = new Date();
  const upcoming = meetings.filter((m) => new Date(m.startsAt) >= now);
  const past = meetings.filter((m) => new Date(m.startsAt) < now);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Calendar"
        description={`${meetings.length} ${meetings.length === 1 ? "meeting" : "meetings"} (${upcoming.length} upcoming).`}
        actions={
          <MeetingFormDialog
            mode="create"
            companies={companies}
            contacts={contacts}
            deals={deals}
          >
            <Button>
              <Plus className="size-4" />
              New meeting
            </Button>
          </MeetingFormDialog>
        }
      />

      {meetings.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No meetings yet"
          description="Schedule meetings linked to your contacts and deals."
          action={
            <MeetingFormDialog
              mode="create"
              companies={companies}
              contacts={contacts}
              deals={deals}
            >
              <Button variant="outline">
                <Plus className="size-4" />
                Schedule a meeting
              </Button>
            </MeetingFormDialog>
          }
        />
      ) : (
        <div className="space-y-6">
          {upcoming.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-medium">Upcoming</h2>
              <ul className="divide-border/60 divide-y rounded-lg border">
                {upcoming.map((m) => (
                  <MeetingRow key={m.id} m={m} />
                ))}
              </ul>
            </section>
          )}
          {past.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-medium text-muted-foreground">
                Past
              </h2>
              <ul className="divide-border/60 divide-y rounded-lg border opacity-70">
                {past.slice(0, 25).map((m) => (
                  <MeetingRow key={m.id} m={m} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function MeetingRow({
  m,
}: {
  m: {
    id: string;
    title: string;
    startsAt: Date;
    endsAt: Date;
    allDay: boolean;
    location: string | null;
    contactId: string | null;
    contactFirstName: string | null;
    contactLastName: string | null;
    companyId: string | null;
    companyName: string | null;
    dealId: string | null;
    dealTitle: string | null;
  };
}) {
  const start = new Date(m.startsAt);
  const end = new Date(m.endsAt);
  const linked: React.ReactNode[] = [];
  if (m.contactId) {
    const name = [m.contactFirstName, m.contactLastName]
      .filter(Boolean)
      .join(" ");
    linked.push(
      <Link
        key="c"
        href={`/contacts/${m.contactId}`}
        className="hover:underline"
      >
        {name || "contact"}
      </Link>,
    );
  }
  if (m.companyId)
    linked.push(
      <Link
        key="co"
        href={`/companies/${m.companyId}`}
        className="hover:underline"
      >
        {m.companyName ?? "company"}
      </Link>,
    );
  if (m.dealId)
    linked.push(
      <Link key="d" href={`/deals/${m.dealId}`} className="hover:underline">
        {m.dealTitle ?? "deal"}
      </Link>,
    );

  return (
    <li className="flex items-center gap-4 px-4 py-3 text-sm">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{m.title}</p>
        <p className="text-muted-foreground text-xs">
          {fmtRange(start, end, m.allDay)}
          {m.location && ` · ${m.location}`}
        </p>
        {linked.length > 0 && (
          <p className="mt-1 flex flex-wrap gap-1 text-xs">
            {linked.map((l, i) => (
              <Badge key={i} variant="outline" className="font-normal">
                {l}
              </Badge>
            ))}
          </p>
        )}
      </div>
      <Button
        size="sm"
        variant="ghost"
        render={
          <a href={`/calendar/${m.id}/ics`} download>
            <Download className="size-4" />
            ICS
          </a>
        }
      />
    </li>
  );
}
