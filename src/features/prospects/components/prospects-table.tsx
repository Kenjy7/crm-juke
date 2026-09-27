"use client";

import { ExternalLink, UserPlus, X } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { BulkActionBar } from "@/features/bulk/bulk-action-bar";
import { useSelection } from "@/features/bulk/use-selection";
import {
  addProspectsAsLeadsAction,
  dismissProspectsAction,
} from "@/features/prospects/actions";
import type { ProspectListItem } from "@/features/prospects/queries";
import { PROSPECT_ROW_SOURCE_LABELS } from "@/features/prospects/schemas";

const dateFormatter = new Intl.DateTimeFormat("nl-BE", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const hostOf = (url: string) =>
  url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");

export function ProspectsTable({
  rows,
  reviewable,
}: {
  rows: ProspectListItem[];
  // Only "new" prospects can be added or dismissed.
  reviewable: boolean;
}) {
  const sel = useSelection();
  const allIds = rows.map((r) => r.prospect.id);
  const allChecked = allIds.length > 0 && allIds.every((id) => sel.has(id));
  const someChecked = !allChecked && allIds.some((id) => sel.has(id));

  const add = useAction(addProspectsAsLeadsAction, {
    onSuccess({ data }) {
      toast.success(`${data?.added ?? 0} added as lead`);
      sel.clear();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });
  const dismiss = useAction(dismissProspectsAction, {
    onSuccess({ data }) {
      toast.success(`${data?.dismissed ?? 0} dismissed`);
      sel.clear();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });
  const busy = add.isExecuting || dismiss.isExecuting;

  return (
    <>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              {reviewable && (
                <TableHead className="w-10">
                  <Checkbox
                    checked={allChecked}
                    indeterminate={someChecked}
                    onCheckedChange={() => sel.toggleAll(allIds)}
                    aria-label="Select all"
                  />
                </TableHead>
              )}
              <TableHead>Business</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Found by</TableHead>
              <TableHead className="text-right" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ prospect: p, searchName }) => (
              <TableRow key={p.id} data-selected={sel.has(p.id)}>
                {reviewable && (
                  <TableCell>
                    <Checkbox
                      checked={sel.has(p.id)}
                      onCheckedChange={() => sel.toggle(p.id)}
                      aria-label={`Select ${p.name}`}
                    />
                  </TableCell>
                )}
                <TableCell className="max-w-64">
                  <p className="truncate font-medium">{p.name}</p>
                  <p className="text-muted-foreground truncate text-xs">
                    {[p.category, p.foundedOn && `since ${dateFormatter.format(new Date(p.foundedOn))}`]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </p>
                  {p.notes && (
                    <p className="text-muted-foreground mt-1 line-clamp-2 whitespace-normal text-xs italic">
                      {p.notes}
                    </p>
                  )}
                </TableCell>
                <TableCell className="text-sm">
                  {p.website ? (
                    <a
                      href={p.website}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:underline block max-w-48 truncate"
                    >
                      {hostOf(p.website)}
                    </a>
                  ) : (
                    <span className="text-amber-600 dark:text-amber-400 text-xs font-medium">
                      No website
                    </span>
                  )}
                  <p className="text-muted-foreground text-xs">
                    {[p.phone, p.email].filter(Boolean).join(" · ") || null}
                  </p>
                </TableCell>
                <TableCell className="text-muted-foreground text-sm">
                  {[p.postalCode, p.city].filter(Boolean).join(" ") || "—"}
                </TableCell>
                <TableCell className="text-muted-foreground text-xs">
                  {PROSPECT_ROW_SOURCE_LABELS[p.source]}
                  {searchName ? ` · ${searchName}` : ""}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-1">
                    {p.mapsUrl && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={p.source === "google_places" ? "Open in Google Maps" : "Open source"}
                        render={<a href={p.mapsUrl} target="_blank" rel="noreferrer" />}
                      >
                        <ExternalLink className="size-4" />
                      </Button>
                    )}
                    {reviewable ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => add.execute({ ids: [p.id] })}
                        >
                          <UserPlus className="size-4" />
                          Add as lead
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label="Dismiss"
                          className="text-muted-foreground"
                          disabled={busy}
                          onClick={() => dismiss.execute({ ids: [p.id] })}
                        >
                          <X className="size-4" />
                        </Button>
                      </>
                    ) : p.contactId ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        render={<Link href={`/contacts/${p.contactId}`} />}
                      >
                        Open lead
                      </Button>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {reviewable && (
        <BulkActionBar count={sel.count} onClear={sel.clear}>
          <Button
            variant="ghost"
            size="sm"
            className="rounded-full"
            disabled={busy}
            onClick={() => add.execute({ ids: [...sel.ids] })}
          >
            <UserPlus className="size-4" />
            Add as lead
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-muted-foreground rounded-full"
            disabled={busy}
            onClick={() => dismiss.execute({ ids: [...sel.ids] })}
          >
            <X className="size-4" />
            Dismiss
          </Button>
        </BulkActionBar>
      )}
    </>
  );
}
