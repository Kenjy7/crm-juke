"use client";

import { Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { deleteTimeEntryAction } from "@/features/time/actions";
import type { TimeEntryListItem } from "@/features/time/queries";
import { formatCents, formatDateString } from "@/lib/format";

function formatHours(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (m === 0) return `${h}h`;
  return `${h}:${String(m).padStart(2, "0")}`;
}

export function TimeEntriesList({ rows }: { rows: TimeEntryListItem[] }) {
  const del = useAction(deleteTimeEntryAction, {
    onSuccess() {
      toast.success("Entry deleted");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  if (rows.length === 0) {
    return (
      <p className="text-muted-foreground rounded-lg border border-dashed py-12 text-center text-sm">
        No time logged yet.
      </p>
    );
  }

  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Date</TableHead>
            <TableHead>Deal</TableHead>
            <TableHead>Description</TableHead>
            <TableHead className="text-right">Hours</TableHead>
            <TableHead className="text-right">Rate</TableHead>
            <TableHead className="text-right">Value</TableHead>
            <TableHead>Status</TableHead>
            <TableHead className="w-12" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ entry, dealTitle }) => {
            const valueCents =
              (BigInt(entry.minutes) * entry.hourlyRateCents) / 60n;
            return (
              <TableRow
                key={entry.id}
                className={entry.invoicedAt ? "opacity-60" : undefined}
              >
                <TableCell className="text-muted-foreground text-sm">
                  {formatDateString(entry.date) ?? "—"}
                </TableCell>
                <TableCell>
                  <Link
                    href={`/deals/${entry.dealId}`}
                    className="hover:underline"
                  >
                    {dealTitle ?? "—"}
                  </Link>
                </TableCell>
                <TableCell className="max-w-md truncate">
                  {entry.description}
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {formatHours(entry.minutes)}
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums text-sm">
                  {entry.hourlyRateCents > 0n
                    ? formatCents(entry.hourlyRateCents, "EUR")
                    : "—"}
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {entry.hourlyRateCents > 0n
                    ? formatCents(valueCents, "EUR")
                    : "—"}
                </TableCell>
                <TableCell>
                  {entry.invoicedAt ? (
                    <span className="text-emerald-700 dark:text-emerald-400 text-xs">
                      Invoiced
                    </span>
                  ) : (
                    <span className="text-muted-foreground text-xs">
                      Unbilled
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  {!entry.invoicedAt && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 text-muted-foreground hover:text-destructive"
                      disabled={del.isExecuting}
                      onClick={() => {
                        if (confirm("Delete this entry?")) {
                          del.execute({ id: entry.id });
                        }
                      }}
                      aria-label="Delete entry"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
