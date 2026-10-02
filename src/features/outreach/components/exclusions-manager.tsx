"use client";

import { Loader2, Plus, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  addExclusionAction,
  setBookingUrlAction,
  removeExclusionAction,
  setDailyLimitAction,
  setRegionsAction,
} from "@/features/outreach/actions";
import { PROVINCE_LABELS, PROVINCES, type Province } from "@/features/outreach/send-rules";

const dateFormatter = new Intl.DateTimeFormat("nl-BE", { day: "2-digit", month: "short", year: "numeric" });

type Row = { id: string; value: string; reason: "manual" | "bounce"; note: string | null; createdAt: Date };

function errorOf(e: { serverError?: string; validationErrors?: unknown }) {
  if (e.serverError) return e.serverError;
  const errs = e.validationErrors as { fieldErrors?: Record<string, string[]> } | undefined;
  return Object.values(errs?.fieldErrors ?? {}).flat()[0] ?? "Check the fields and try again.";
}

export function ExclusionsManager({ rows }: { rows: Row[] }) {
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");

  const add = useAction(addExclusionAction, {
    onSuccess() {
      toast.success("Added to the exclusion list");
      setValue("");
      setNote("");
    },
    onError({ error }) {
      toast.error(errorOf(error));
    },
  });
  const remove = useAction(removeExclusionAction, {
    onError({ error }) {
      toast.error(errorOf(error));
    },
  });

  return (
    <div className="flex flex-col gap-4">
      <form
        className="grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
        onSubmit={(e) => {
          e.preventDefault();
          add.execute({ value, note: note || undefined, reason: "manual" });
        }}
      >
        <Field>
          <FieldLabel htmlFor="exclusion-value">Address or domain</FieldLabel>
          <Input
            id="exclusion-value"
            value={value}
            placeholder="jan@bedrijf.be or bedrijf.be"
            onChange={(e) => setValue(e.target.value)}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="exclusion-note">Note (optional)</FieldLabel>
          <Input
            id="exclusion-note"
            value={note}
            placeholder="Competitor, asked by phone, …"
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        <Button type="submit" disabled={add.isExecuting || !value.trim()}>
          {add.isExecuting ? <Loader2 className="size-4 animate-spin" /> : <Plus className="size-4" />}
          Add
        </Button>
      </form>

      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nothing on the list yet.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Address or domain</TableHead>
                <TableHead>Why</TableHead>
                <TableHead className="hidden sm:table-cell">Added</TableHead>
                <TableHead className="w-10" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium break-all">{r.value}</TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {r.reason === "bounce" ? "Bounced" : "Excluded"}
                    {r.note && ` · ${r.note}`}
                  </TableCell>
                  <TableCell className="text-muted-foreground hidden text-sm sm:table-cell">
                    {dateFormatter.format(r.createdAt)}
                  </TableCell>
                  <TableCell>
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={`Remove ${r.value}`}
                      disabled={remove.isExecuting}
                      onClick={() => remove.execute({ id: r.id })}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

export function DailyLimitForm({ dailyLimit }: { dailyLimit: number }) {
  const [limit, setLimit] = useState(String(dailyLimit));
  const save = useAction(setDailyLimitAction, {
    onSuccess() {
      toast.success("Daily limit saved");
    },
    onError({ error }) {
      toast.error(errorOf(error));
    },
  });

  return (
    <form
      className="flex items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        save.execute({ dailyLimit: Number(limit) });
      }}
    >
      <Field className="w-32">
        <FieldLabel htmlFor="daily-limit">Mails per day</FieldLabel>
        <Input
          id="daily-limit"
          type="number"
          min={1}
          max={50}
          value={limit}
          onChange={(e) => setLimit(e.target.value)}
        />
      </Field>
      <Button type="submit" variant="outline" disabled={save.isExecuting || Number(limit) === dailyLimit}>
        {save.isExecuting && <Loader2 className="size-4 animate-spin" />}
        Save
      </Button>
    </form>
  );
}

export function RegionsForm({ regions }: { regions: readonly Province[] }) {
  const [picked, setPicked] = useState<Province[]>([...regions]);
  const save = useAction(setRegionsAction, {
    onSuccess() {
      toast.success("Regions saved");
    },
    onError({ error }) {
      toast.error(errorOf(error));
    },
  });
  const changed = picked.length !== regions.length || picked.some((p) => !regions.includes(p));

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.execute({ regions: picked });
      }}
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {PROVINCES.map((p) => (
          <label key={p} className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={picked.includes(p)}
              onCheckedChange={(v) =>
                setPicked((cur) => (v === true ? [...cur, p] : cur.filter((x) => x !== p)))
              }
            />
            {PROVINCE_LABELS[p]}
          </label>
        ))}
      </div>
      <div>
        <Button type="submit" variant="outline" disabled={save.isExecuting || !changed || picked.length === 0}>
          {save.isExecuting && <Loader2 className="size-4 animate-spin" />}
          Save
        </Button>
      </div>
    </form>
  );
}

export function BookingLinkForm({ bookingUrl }: { bookingUrl: string | null }) {
  const [url, setUrl] = useState(bookingUrl ?? "");
  const save = useAction(setBookingUrlAction, {
    onSuccess() {
      toast.success("Booking link saved");
    },
    onError({ error }) {
      toast.error(errorOf(error));
    },
  });

  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        save.execute({ bookingUrl: url.trim() });
      }}
    >
      <Field className="min-w-64 flex-1">
        <FieldLabel htmlFor="booking-url">Booking link</FieldLabel>
        <Input
          id="booking-url"
          type="url"
          value={url}
          placeholder="https://calendly.com/jouw-naam/kennismaking"
          onChange={(e) => setUrl(e.target.value)}
        />
      </Field>
      <Button type="submit" variant="outline" disabled={save.isExecuting || url.trim() === (bookingUrl ?? "")}>
        {save.isExecuting && <Loader2 className="size-4 animate-spin" />}
        Save
      </Button>
    </form>
  );
}
