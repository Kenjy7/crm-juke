"use client";

import { AlertCircle, MapPin, Landmark, Pencil, Play, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  deleteProspectSearchAction,
  runProspectSearchAction,
} from "@/features/prospects/actions";
import { SearchDialog } from "@/features/prospects/components/search-dialog";
import type { ProspectSource } from "@/features/prospects/schemas";
import type { ProspectSearch } from "@/lib/db/schema";

const dateTime = new Intl.DateTimeFormat("nl-BE", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function describe(search: ProspectSearch) {
  const c = search.config as Record<string, unknown>;
  if (search.source === "google_places") {
    return `"${c.query}"${c.onlyWithoutWebsite ? " · without website" : ""}`;
  }
  const parts = [`postal codes ${((c.postCodes as string[]) ?? []).join(", ")}`];
  const nace = (c.naceCodes as string[]) ?? [];
  if (nace.length) parts.push(`NACE ${nace.join(", ")}`);
  if (c.foundedWithinDays) parts.push(`started ≤ ${c.foundedWithinDays} days ago`);
  return parts.join(" · ");
}

function SearchRow({
  search,
  configured,
}: {
  search: ProspectSearch;
  configured: Record<ProspectSource, boolean>;
}) {
  const run = useAction(runProspectSearchAction, {
    onSuccess({ data }) {
      if (!data) return;
      toast.success(
        data.finished
          ? `${data.added} new ${data.added === 1 ? "prospect" : "prospects"} found`
          : `${data.added} found so far — the rest is scanned automatically in the next hourly runs`,
      );
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });
  const del = useAction(deleteProspectSearchAction, {
    onSuccess() {
      toast.success("Search deleted");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const Icon = search.source === "google_places" ? MapPin : Landmark;

  return (
    <li className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-0.5">
        <p className="flex items-center gap-2 text-sm font-medium">
          <Icon className="text-muted-foreground size-4 shrink-0" />
          <span className="truncate">{search.name}</span>
        </p>
        <p className="text-muted-foreground truncate text-xs">{describe(search)}</p>
        <p className="text-muted-foreground text-xs">
          {search.lastRunAt
            ? `Last run ${dateTime.format(search.lastRunAt)} · ${search.lastFoundCount ?? 0} new`
            : "Not run yet"}
          {search.cursor ? " · scan in progress" : ""}
          {search.autoRun ? " · weekly" : " · manual only"}
        </p>
        {search.lastError && (
          <p className="text-destructive flex items-start gap-1.5 text-xs">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            {search.lastError}
          </p>
        )}
      </div>
      <div className="flex shrink-0 gap-1">
        <Button
          size="sm"
          variant="outline"
          disabled={run.isExecuting || !configured[search.source]}
          onClick={() => run.execute({ id: search.id })}
        >
          <Play className="size-4" />
          {run.isExecuting ? "Searching…" : "Run now"}
        </Button>
        <SearchDialog search={search} configured={configured}>
          <Button size="sm" variant="ghost" aria-label="Edit search">
            <Pencil className="size-4" />
          </Button>
        </SearchDialog>
        <Button
          size="sm"
          variant="ghost"
          aria-label="Delete search"
          className="text-muted-foreground hover:text-destructive"
          disabled={del.isExecuting}
          onClick={() => {
            if (confirm(`Delete the search "${search.name}"? Found prospects stay.`)) {
              del.execute({ id: search.id });
            }
          }}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </li>
  );
}

export function SearchesList({
  searches,
  configured,
}: {
  searches: ProspectSearch[];
  configured: Record<ProspectSource, boolean>;
}) {
  return (
    <ul className="divide-y rounded-lg border">
      {searches.map((s) => (
        <SearchRow key={s.id} search={s} configured={configured} />
      ))}
    </ul>
  );
}
