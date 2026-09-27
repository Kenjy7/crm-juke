"use client";

import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { saveProspectSearchAction } from "@/features/prospects/actions";
import {
  PROSPECT_SOURCE_LABELS,
  splitCodes,
  type ProspectSource,
} from "@/features/prospects/schemas";
import type { ProspectSearch } from "@/lib/db/schema";

type State = {
  name: string;
  source: ProspectSource;
  autoRun: boolean;
  query: string;
  onlyWithoutWebsite: boolean;
  postCodes: string;
  naceCodes: string;
  foundedWithinDays: string;
};

function initialState(search?: ProspectSearch): State {
  const c = (search?.config ?? {}) as Record<string, unknown>;
  return {
    name: search?.name ?? "",
    source: search?.source ?? "google_places",
    autoRun: search?.autoRun ?? true,
    query: (c.query as string) ?? "",
    onlyWithoutWebsite: (c.onlyWithoutWebsite as boolean) ?? false,
    postCodes: ((c.postCodes as string[]) ?? []).join(", "),
    naceCodes: ((c.naceCodes as string[]) ?? []).join(", "),
    foundedWithinDays:
      c.foundedWithinDays != null ? String(c.foundedWithinDays) : "",
  };
}

export function SearchDialog({
  search,
  configured,
  children,
}: {
  search?: ProspectSearch;
  configured: Record<ProspectSource, boolean>;
  children: React.ReactElement;
}) {
  const [open, setOpen] = useState(false);
  const [s, setS] = useState<State>(() => initialState(search));
  const set = <K extends keyof State>(k: K, v: State[K]) =>
    setS((prev) => ({ ...prev, [k]: v }));

  // Start from the saved values every time the dialog opens.
  const onOpenChange = (next: boolean) => {
    if (next) setS(initialState(search));
    setOpen(next);
  };

  const save = useAction(saveProspectSearchAction, {
    onSuccess() {
      toast.success(search ? "Search updated" : "Search saved");
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
      const v = error.validationErrors as
        | { formErrors?: string[]; fieldErrors?: Record<string, string[]> }
        | undefined;
      const [field, messages] = Object.entries(v?.fieldErrors ?? {})[0] ?? [];
      const labels: Record<string, string> = {
        name: "Name",
        config:
          s.source === "google_places" ? "Search" : "Postal codes / NACE codes",
      };
      const first = v?.formErrors?.[0]
        ? v.formErrors[0]
        : field && messages?.[0]
          ? `${labels[field] ?? field}: ${messages[0]}`
          : null;
      if (first) toast.error(first);
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const base = { id: search?.id, name: s.name, autoRun: s.autoRun };
    if (s.source === "google_places") {
      save.execute({
        ...base,
        source: "google_places",
        config: { query: s.query, onlyWithoutWebsite: s.onlyWithoutWebsite },
      });
    } else {
      const days = s.foundedWithinDays.trim();
      save.execute({
        ...base,
        source: "kbo",
        config: {
          postCodes: splitCodes(s.postCodes),
          naceCodes: splitCodes(s.naceCodes),
          foundedWithinDays: days ? Number(days) : null,
        },
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger render={children} />
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{search ? "Edit search" : "New prospect search"}</DialogTitle>
          <DialogDescription>
            Found businesses land in the review list below. Nothing becomes a
            lead until you add it.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} noValidate>
          <FieldGroup>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="ps-name">Name *</FieldLabel>
                <Input
                  id="ps-name"
                  autoFocus
                  placeholder="e.g. Kappers Gent"
                  value={s.name}
                  onChange={(e) => set("name", e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="ps-source">Source</FieldLabel>
                <Select
                  value={s.source}
                  disabled={!!search}
                  onValueChange={(v) =>
                    set("source", (v as ProspectSource) ?? "google_places")
                  }
                >
                  <SelectTrigger id="ps-source">
                    <SelectValue>
                      {(v: ProspectSource) => PROSPECT_SOURCE_LABELS[v]}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="google_places">Google Maps</SelectItem>
                    <SelectItem value="kbo">KBO</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            {!configured[s.source] && (
              <p className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
                {s.source === "google_places"
                  ? "GOOGLE_PLACES_API_KEY is not set on the server yet — you can save the search, but it can't run until the key is added."
                  : "CBEAPI_KEY is not set on the server yet — you can save the search, but it can't run until the key is added (free at cbeapi.be)."}
              </p>
            )}

            {s.source === "google_places" ? (
              <>
                <Field>
                  <FieldLabel htmlFor="ps-query">Search *</FieldLabel>
                  <Input
                    id="ps-query"
                    placeholder="e.g. kapper Gent"
                    value={s.query}
                    onChange={(e) => set("query", e.target.value)}
                  />
                  <FieldDescription>
                    What you&apos;d type in Google Maps: a sector and a place.
                    Up to 60 results per run.
                  </FieldDescription>
                </Field>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={s.onlyWithoutWebsite}
                    onCheckedChange={(v) => set("onlyWithoutWebsite", v === true)}
                  />
                  Only businesses without a website
                </label>
              </>
            ) : (
              <>
                <Field>
                  <FieldLabel htmlFor="ps-post">Postal codes *</FieldLabel>
                  <Input
                    id="ps-post"
                    placeholder="e.g. 9000, 9050, 9820"
                    value={s.postCodes}
                    onChange={(e) => set("postCodes", e.target.value)}
                  />
                  <FieldDescription>
                    Every company in these postal codes is checked, so large
                    cities take a few hourly runs to scan fully.
                  </FieldDescription>
                </Field>
                <Field>
                  <FieldLabel htmlFor="ps-nace">NACE codes</FieldLabel>
                  <Input
                    id="ps-nace"
                    placeholder="e.g. 96021, 56"
                    value={s.naceCodes}
                    onChange={(e) => set("naceCodes", e.target.value)}
                  />
                  <FieldDescription>
                    Prefixes work: 56 matches all restaurants and cafés. Empty
                    means any activity.
                  </FieldDescription>
                </Field>
                <Field>
                  <FieldLabel htmlFor="ps-days">Started within (days)</FieldLabel>
                  <Input
                    id="ps-days"
                    type="number"
                    min={1}
                    placeholder="e.g. 90 — empty for any age"
                    value={s.foundedWithinDays}
                    onChange={(e) => set("foundedWithinDays", e.target.value)}
                  />
                </Field>
              </>
            )}

            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={s.autoRun}
                onCheckedChange={(v) => set("autoRun", v === true)}
              />
              Run automatically every week
            </label>
          </FieldGroup>

          <DialogFooter className="mt-6">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={save.isExecuting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={save.isExecuting}>
              {save.isExecuting ? "Saving…" : "Save search"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
