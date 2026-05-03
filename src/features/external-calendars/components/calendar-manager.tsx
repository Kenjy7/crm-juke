"use client";

import {
  AlertCircle,
  ExternalLink,
  Eye,
  EyeOff,
  Plus,
  Trash2,
} from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  createExternalCalendarAction,
  deleteExternalCalendarAction,
  updateExternalCalendarAction,
} from "@/features/external-calendars/actions";
import { CALENDAR_COLOR_CLASSES } from "@/features/external-calendars/colors";
import type { ExternalCalendarRow } from "@/features/external-calendars/queries";
import {
  CALENDAR_COLORS,
  type CalendarColor,
} from "@/features/external-calendars/schemas";
import { cn } from "@/lib/utils";

export function CalendarManager({
  calendars,
  currentUserId,
}: {
  calendars: ExternalCalendarRow[];
  currentUserId: string;
}) {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base">Shared calendars</CardTitle>
            <CardDescription>
              Paste your Google Calendar &quot;secret iCal address&quot; (or
              any ICS URL) so your team sees when you&apos;re busy on the
              shared <a href="/calendar" className="underline">/calendar</a>{" "}
              view.
            </CardDescription>
          </div>
          <ConnectButton />
        </CardHeader>
        <CardContent>
          {calendars.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No calendars connected yet. Click <b>Add calendar</b> to paste
              your first feed.
            </p>
          ) : (
            <ul className="divide-border/60 divide-y">
              {calendars.map((c) => (
                <CalendarRow
                  key={c.id}
                  calendar={c}
                  isOwner={c.userId === currentUserId}
                />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <HelpCard />
    </div>
  );
}

function ConnectButton() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [color, setColor] = useState<CalendarColor>("blue");

  const create = useAction(createExternalCalendarAction, {
    onSuccess({ data }) {
      toast.success(
        data?.eventCount !== undefined
          ? `Connected — synced ${data.eventCount} events`
          : "Calendar connected",
      );
      setOpen(false);
      setName("");
      setUrl("");
      setColor("blue");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button>
            <Plus className="size-4" />
            Add calendar
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Connect a calendar</DialogTitle>
          <DialogDescription>
            Paste an iCalendar (.ics) URL. We&apos;ll fetch it on every
            page load — Google updates the public feed every few hours.
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="cal-name">Display name</FieldLabel>
            <Input
              id="cal-name"
              autoFocus
              placeholder="e.g. Juke — work"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="cal-url">ICS URL</FieldLabel>
            <Input
              id="cal-url"
              placeholder="https://calendar.google.com/calendar/ical/…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              spellCheck={false}
              autoComplete="off"
            />
            <FieldDescription>
              In Google Calendar: settings of the calendar → &quot;Secret
              address in iCal format&quot;. Treat this URL as a password.
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel>Colour</FieldLabel>
            <div className="flex flex-wrap gap-2">
              {CALENDAR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={cn(
                    "size-7 rounded-md border transition",
                    CALENDAR_COLOR_CLASSES[c].dot,
                    color === c
                      ? "ring-2 ring-offset-2 ring-offset-background"
                      : "opacity-70 hover:opacity-100",
                    color === c && CALENDAR_COLOR_CLASSES[c].ring,
                  )}
                  aria-label={`Color ${c}`}
                />
              ))}
            </div>
          </Field>
        </FieldGroup>
        <DialogFooter className="mt-4">
          <Button
            variant="ghost"
            onClick={() => setOpen(false)}
            disabled={create.isExecuting}
          >
            Cancel
          </Button>
          <Button
            onClick={() => create.execute({ name, icsUrl: url, color })}
            disabled={
              create.isExecuting || !name.trim() || url.trim().length < 10
            }
          >
            {create.isExecuting ? "Connecting…" : "Connect"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function CalendarRow({
  calendar,
  isOwner,
}: {
  calendar: ExternalCalendarRow;
  isOwner: boolean;
}) {
  const update = useAction(updateExternalCalendarAction, {
    onSuccess() {
      toast.success("Updated");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const remove = useAction(deleteExternalCalendarAction, {
    onSuccess() {
      toast.success("Removed");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const cl = CALENDAR_COLOR_CLASSES[calendar.color as CalendarColor];

  return (
    <li className="flex items-center gap-3 py-3 text-sm">
      <span
        className={cn("size-3 rounded-full shrink-0", cl.dot)}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{calendar.name}</p>
        <p className="text-muted-foreground text-xs">
          {calendar.lastError ? (
            <span className="text-amber-600 dark:text-amber-400 inline-flex items-center gap-1">
              <AlertCircle className="size-3" />
              {calendar.lastError}
            </span>
          ) : calendar.lastSyncedAt ? (
            `Last synced ${calendar.lastSyncedAt.toLocaleString("en-GB")} · ${calendar.lastEventCount ?? 0} events`
          ) : (
            "Pending first sync"
          )}
          {!isOwner && " · added by another member"}
        </p>
      </div>
      {isOwner && (
        <>
          <Button
            variant="ghost"
            size="sm"
            disabled={update.isExecuting}
            onClick={() =>
              update.execute({
                id: calendar.id,
                name: calendar.name,
                icsUrl: calendar.icsUrl,
                color: calendar.color as CalendarColor,
                enabled: !calendar.enabled,
              })
            }
            aria-label={calendar.enabled ? "Hide" : "Show"}
          >
            {calendar.enabled ? (
              <Eye className="size-4" />
            ) : (
              <EyeOff className="size-4 opacity-50" />
            )}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground hover:text-destructive"
            disabled={remove.isExecuting}
            onClick={() => {
              if (confirm(`Remove "${calendar.name}"?`)) {
                remove.execute({ id: calendar.id });
              }
            }}
            aria-label="Remove"
          >
            <Trash2 className="size-4" />
          </Button>
        </>
      )}
    </li>
  );
}

function HelpCard() {
  return (
    <Card size="sm">
      <CardHeader>
        <CardTitle className="text-sm">How to find your Google ICS URL</CardTitle>
      </CardHeader>
      <CardContent className="text-muted-foreground space-y-2 text-sm">
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            Open{" "}
            <a
              href="https://calendar.google.com/calendar/u/0/r/settings"
              target="_blank"
              rel="noreferrer"
              className="text-foreground inline-flex items-center gap-1 underline"
            >
              Google Calendar settings
              <ExternalLink className="size-3" />
            </a>
          </li>
          <li>
            Pick the calendar you want to share in the left sidebar
            (&quot;Settings for my calendars&quot;).
          </li>
          <li>
            Scroll to <b>Integrate calendar</b> and copy{" "}
            <b>Secret address in iCal format</b>.
          </li>
          <li>Paste it above.</li>
        </ol>
        <p className="text-xs">
          The secret URL exposes every event title — only share it inside a
          workspace you trust. You can revoke + regenerate it from the same
          settings page.
        </p>
      </CardContent>
    </Card>
  );
}
