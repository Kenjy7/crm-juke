import { CalendarDays, Download, Plus, Settings2 } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { listContactsForSelect } from "@/features/contacts/queries";
import { listDealsForSelect } from "@/features/deals/queries";
import { CALENDAR_COLOR_CLASSES } from "@/features/external-calendars/colors";
import {
  listExternalCalendars,
  listSharedCalendarEvents,
  type SharedCalendarEvent,
} from "@/features/external-calendars/queries";
import type { CalendarColor } from "@/features/external-calendars/schemas";
import { MeetingFormDialog } from "@/features/meetings/components/meeting-form-dialog";
import { listMeetings } from "@/features/meetings/queries";
import { cn } from "@/lib/utils";

const DAY_MS = 86_400_000;

type MeetingEntry = {
  kind: "meeting";
  id: string;
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  location: string | null;
  contactId: string | null;
  contactName: string | null;
  companyId: string | null;
  companyName: string | null;
  dealId: string | null;
  dealTitle: string | null;
};

type ExternalEntry = {
  kind: "external";
  id: string;
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  location: string | null;
  calendarName: string;
  calendarColor: CalendarColor;
};

type Entry = MeetingEntry | ExternalEntry;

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
  // Pull a generous window so we can show the past two weeks + the
  // upcoming three months in one go.
  const now = new Date();
  const from = new Date(now.getTime() - 14 * DAY_MS);
  const to = new Date(now.getTime() + 90 * DAY_MS);

  const [meetings, externalEvents, externalFeeds, companies, contacts, deals] =
    await Promise.all([
      listMeetings(),
      listSharedCalendarEvents({ from, to }),
      listExternalCalendars(),
      listCompaniesForSelect(),
      listContactsForSelect(),
      listDealsForSelect(),
    ]);

  const entries: Entry[] = [
    ...meetings.map((m): MeetingEntry => {
      const contactName =
        [m.contactFirstName, m.contactLastName].filter(Boolean).join(" ") ||
        null;
      return {
        kind: "meeting",
        id: m.id,
        title: m.title,
        start: new Date(m.startsAt),
        end: new Date(m.endsAt),
        allDay: m.allDay,
        location: m.location,
        contactId: m.contactId,
        contactName,
        companyId: m.companyId,
        companyName: m.companyName,
        dealId: m.dealId,
        dealTitle: m.dealTitle,
      };
    }),
    ...externalEvents.map(
      (e: SharedCalendarEvent): ExternalEntry => ({
        kind: "external",
        id: `${e.calendarId}-${e.uid}-${e.start.toISOString()}`,
        title: e.title,
        start: e.start,
        end: e.end,
        allDay: e.allDay,
        location: e.location,
        calendarName: e.calendarName,
        calendarColor: e.calendarColor,
      }),
    ),
  ];

  const upcoming = entries
    .filter((e) => e.end >= now)
    .sort((a, b) => a.start.getTime() - b.start.getTime());
  const past = entries
    .filter((e) => e.end < now)
    .sort((a, b) => b.start.getTime() - a.start.getTime());

  const enabledFeeds = externalFeeds.filter((f) => f.enabled);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Calendar"
        description={`${meetings.length} CRM meetings · ${externalEvents.length} events from ${enabledFeeds.length} shared ${enabledFeeds.length === 1 ? "calendar" : "calendars"}.`}
        actions={
          <>
            <Button
              variant="outline"
              render={<Link href="/settings/calendar" />}
            >
              <Settings2 className="size-4" />
              Calendars
            </Button>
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
          </>
        }
      />

      {externalFeeds.length > 0 && (
        <div className="border-border/60 flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2 text-sm">
          <span className="text-muted-foreground text-xs font-medium uppercase tracking-wider">
            Shared
          </span>
          {externalFeeds.map((f) => {
            const cl = CALENDAR_COLOR_CLASSES[f.color as CalendarColor];
            return (
              <span
                key={f.id}
                className={cn(
                  "inline-flex items-center gap-1.5",
                  !f.enabled && "opacity-40",
                )}
              >
                <span className={cn("size-2 rounded-full", cl.dot)} />
                {f.name}
              </span>
            );
          })}
        </div>
      )}

      {entries.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No meetings yet"
          description="Schedule meetings linked to your contacts and deals — or connect a Google Calendar in settings to share what you're up to with the team."
          action={
            <div className="flex flex-wrap gap-2">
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
              <Button
                variant="outline"
                render={<Link href="/settings/calendar" />}
              >
                <CalendarDays className="size-4" />
                Connect a calendar
              </Button>
            </div>
          }
        />
      ) : (
        <div className="space-y-6">
          {upcoming.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-medium">Upcoming</h2>
              <ul className="divide-border/60 divide-y rounded-lg border">
                {upcoming.map((e) => (
                  <EntryRow key={e.id} entry={e} />
                ))}
              </ul>
            </section>
          )}
          {past.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-muted-foreground text-sm font-medium">
                Past
              </h2>
              <ul className="divide-border/60 divide-y rounded-lg border opacity-70">
                {past.slice(0, 25).map((e) => (
                  <EntryRow key={e.id} entry={e} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

function EntryRow({ entry }: { entry: Entry }) {
  if (entry.kind === "external") {
    const cl = CALENDAR_COLOR_CLASSES[entry.calendarColor];
    return (
      <li className="flex items-start gap-4 px-4 py-3 text-sm">
        <span
          className={cn("mt-1.5 size-2 shrink-0 rounded-full", cl.dot)}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{entry.title}</p>
          <p className="text-muted-foreground text-xs">
            {fmtRange(entry.start, entry.end, entry.allDay)}
            {entry.location && ` · ${entry.location}`}
          </p>
          <span
            className={cn(
              "mt-1 inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider",
              cl.chip,
            )}
          >
            {entry.calendarName}
          </span>
        </div>
      </li>
    );
  }

  const linked: React.ReactNode[] = [];
  if (entry.contactId && entry.contactName) {
    linked.push(
      <Link
        key="c"
        href={`/contacts/${entry.contactId}`}
        className="hover:underline"
      >
        {entry.contactName}
      </Link>,
    );
  }
  if (entry.companyId)
    linked.push(
      <Link
        key="co"
        href={`/companies/${entry.companyId}`}
        className="hover:underline"
      >
        {entry.companyName ?? "company"}
      </Link>,
    );
  if (entry.dealId)
    linked.push(
      <Link
        key="d"
        href={`/deals/${entry.dealId}`}
        className="hover:underline"
      >
        {entry.dealTitle ?? "deal"}
      </Link>,
    );

  return (
    <li className="flex items-start gap-4 px-4 py-3 text-sm">
      <span
        className="mt-1.5 size-2 shrink-0 rounded-full bg-primary"
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{entry.title}</p>
        <p className="text-muted-foreground text-xs">
          {fmtRange(entry.start, entry.end, entry.allDay)}
          {entry.location && ` · ${entry.location}`}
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
          <a href={`/calendar/${entry.id}/ics`} download>
            <Download className="size-4" />
            ICS
          </a>
        }
      />
    </li>
  );
}
