"use client";

import { ExternalLink, Flame, RotateCcw, ThumbsDown, ThumbsUp, UserPlus, X } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { useState } from "react";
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
  restoreProspectsAction,
} from "@/features/prospects/actions";
import { DismissMenu } from "@/features/prospects/components/dismiss-menu";
import { ProspectDetailsSheet } from "@/features/prospects/components/prospect-details-sheet";
import type { Fit } from "@/features/prospects/learning";
import type { ProspectListItem } from "@/features/prospects/queries";
import {
  DISMISS_REASON_LABELS,
  PROSPECT_ROW_SOURCE_LABELS,
  type DismissReason,
} from "@/features/prospects/schemas";
import { WARM_THRESHOLD } from "@/features/prospects/warmth";
import { cn } from "@/lib/utils";

const dateFormatter = new Intl.DateTimeFormat("nl-BE", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const hostOf = (url: string) =>
  url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");

function FitCell({ fit }: { fit: Fit | undefined }) {
  if (!fit) return <span className="text-muted-foreground text-xs">—</span>;
  const tone = fit.weak
    ? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
    : fit.score >= 60
      ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
      : "bg-muted text-foreground";
  return (
    <div className="flex max-w-56 flex-col gap-1">
      <span
        className={cn("w-fit rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums", tone)}
      >
        {fit.score}%{fit.weak ? " · likely no fit" : ""}
      </span>
      {fit.hints.map((h) => (
        <span
          key={h.text}
          className="text-muted-foreground flex items-start gap-1 whitespace-normal text-xs"
        >
          {h.positive ? (
            <ThumbsUp className="mt-0.5 size-3 shrink-0 text-emerald-600" />
          ) : (
            <ThumbsDown className="mt-0.5 size-3 shrink-0 text-amber-600" />
          )}
          {h.text}
        </span>
      ))}
    </div>
  );
}

function WarmthCell({ prospect: p, fit }: { prospect: ProspectListItem["prospect"]; fit: Fit | undefined }) {
  if (p.warmth === null) {
    // Not researched yet: what the learner thinks, if anything.
    return (
      <div className="flex flex-col gap-1">
        <FitCell fit={fit} />
        <span className="text-muted-foreground text-xs">
          {p.warmthReasons?.[0]?.text ?? "Not checked yet"}
        </span>
      </div>
    );
  }
  const tone =
    p.warmth >= WARM_THRESHOLD
      ? "bg-orange-500/15 text-orange-700 dark:text-orange-400"
      : p.warmth >= 40
        ? "bg-muted text-foreground"
        : "bg-muted text-muted-foreground";
  return (
    <div className="flex max-w-60 flex-col gap-1">
      <span
        className={cn(
          "inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
          tone,
        )}
        title="Warmth: fit, reachability, pain points and activity, 0 to 100"
      >
        {p.warmth >= WARM_THRESHOLD && <Flame className="size-3" />}
        {p.warmth}
        {p.warmth >= WARM_THRESHOLD ? " · warm" : ""}
      </span>
      {(p.warmthReasons ?? []).slice(0, 3).map((r) => (
        <span
          key={r.text}
          className="text-muted-foreground flex items-start gap-1 whitespace-normal text-xs"
        >
          {r.positive ? (
            <ThumbsUp className="mt-0.5 size-3 shrink-0 text-emerald-600" />
          ) : (
            <ThumbsDown className="mt-0.5 size-3 shrink-0 text-amber-600" />
          )}
          {r.text}
        </span>
      ))}
    </div>
  );
}

export function ProspectsTable({
  rows,
  reviewable,
  fits,
}: {
  rows: ProspectListItem[];
  // Only "new" prospects can be added or dismissed.
  reviewable: boolean;
  // Learned fit per prospect id; absent until there is enough history.
  fits?: Record<string, Fit>;
}) {
  const sel = useSelection();
  const [openId, setOpenId] = useState<string | null>(null);
  const openItem = rows.find((r) => r.prospect.id === openId) ?? null;
  const close = () => setOpenId(null);
  const allIds = rows.map((r) => r.prospect.id);
  const allChecked = allIds.length > 0 && allIds.every((id) => sel.has(id));
  const someChecked = !allChecked && allIds.some((id) => sel.has(id));

  const add = useAction(addProspectsAsLeadsAction, {
    onSuccess({ data }) {
      toast.success(`${data?.added ?? 0} added as lead`);
      sel.clear();
      close();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });
  const dismiss = useAction(dismissProspectsAction, {
    onSuccess({ data }) {
      toast.success(`${data?.dismissed ?? 0} dismissed`);
      sel.clear();
      close();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });
  const restore = useAction(restoreProspectsAction, {
    onSuccess({ data }) {
      toast.success(`${data?.restored ?? 0} back in review`);
      close();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });
  const busy = add.isExecuting || dismiss.isExecuting || restore.isExecuting;
  const showFit = reviewable;
  const dismissIds = (ids: string[]) => (reason: DismissReason, note: string | null) =>
    dismiss.execute({ ids, reason, note });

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
              {showFit && <TableHead>Warmth</TableHead>}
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
                {showFit && (
                  <TableCell className="align-top">
                    <WarmthCell prospect={p} fit={fits?.[p.id]} />
                  </TableCell>
                )}
                <TableCell className="max-w-64">
                  <button
                    type="button"
                    onClick={() => setOpenId(p.id)}
                    className="block max-w-full truncate text-left font-medium hover:underline"
                  >
                    {p.name}
                  </button>
                  <p className="text-muted-foreground truncate text-xs">
                    {[p.category, p.foundedOn && `since ${dateFormatter.format(new Date(p.foundedOn))}`]
                      .filter(Boolean)
                      .join(" · ") || "—"}
                  </p>
                  {p.notes && (
                    <button
                      type="button"
                      onClick={() => setOpenId(p.id)}
                      className="text-muted-foreground hover:text-foreground mt-1 line-clamp-2 whitespace-normal text-left text-xs italic"
                    >
                      {p.notes}
                    </button>
                  )}
                  {p.status === "dismissed" && (p.dismissReason || p.dismissNote) && (
                    <p className="text-muted-foreground mt-1 whitespace-normal text-xs">
                      Skipped:{" "}
                      {[
                        p.dismissReason &&
                          DISMISS_REASON_LABELS[p.dismissReason as DismissReason],
                        p.dismissNote,
                      ]
                        .filter(Boolean)
                        .join(" — ")}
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
                        <DismissMenu
                          disabled={busy}
                          onDismiss={dismissIds([p.id])}
                          trigger={
                            <Button
                              size="sm"
                              variant="ghost"
                              aria-label="Dismiss"
                              className="text-muted-foreground"
                            >
                              <X className="size-4" />
                            </Button>
                          }
                        />
                      </>
                    ) : p.status === "dismissed" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() => restore.execute({ ids: [p.id] })}
                      >
                        <RotateCcw className="size-4" />
                        Restore
                      </Button>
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

      <ProspectDetailsSheet
        item={openItem}
        fit={openItem && fits ? fits[openItem.prospect.id] : undefined}
        busy={busy}
        onOpenChange={(open) => !open && close()}
        onAdd={(id) => add.execute({ ids: [id] })}
        onDismiss={(id, reason, note) => dismiss.execute({ ids: [id], reason, note })}
        onRestore={(id) => restore.execute({ ids: [id] })}
      />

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
          <DismissMenu
            disabled={busy}
            onDismiss={dismissIds([...sel.ids])}
            trigger={
              <Button
                variant="ghost"
                size="sm"
                className="text-muted-foreground rounded-full"
              >
                <X className="size-4" />
                Dismiss
              </Button>
            }
          />
        </BulkActionBar>
      )}
    </>
  );
}
