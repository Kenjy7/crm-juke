"use client";

import { CalendarDays, Download } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Meeting } from "@/lib/db/schema";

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

export function MeetingsList({
  meetings,
  emptyHint,
}: {
  meetings: Meeting[];
  emptyHint?: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <CalendarDays className="size-4" />
          Meetings
          <span className="text-muted-foreground text-xs font-normal">
            {meetings.length}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {meetings.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            {emptyHint ?? "No meetings linked yet."}
          </p>
        ) : (
          <ul className="divide-border/60 divide-y rounded-md border">
            {meetings.map((m) => {
              const start = new Date(m.startsAt);
              const end = new Date(m.endsAt);
              return (
                <li
                  key={m.id}
                  className="flex items-center gap-3 px-3 py-2 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium">{m.title}</p>
                    <p className="text-muted-foreground text-xs">
                      {fmtRange(start, end, m.allDay)}
                      {m.location && ` · ${m.location}`}
                    </p>
                  </div>
                  {m.conferenceUrl && (
                    <Button
                      size="sm"
                      variant="ghost"
                      render={
                        <Link
                          href={m.conferenceUrl}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Join
                        </Link>
                      }
                    />
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    render={
                      <a href={`/calendar/${m.id}/ics`} download>
                        <Download className="size-4" />
                      </a>
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
