"use client";

import {
  ExternalLink,
  Globe,
  Mail,
  Phone,
  RotateCcw,
  Send,
  ThumbsDown,
  ThumbsUp,
  UserPlus,
  X,
} from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { DismissMenu } from "@/features/prospects/components/dismiss-menu";
import type { Fit } from "@/features/prospects/learning";
import type { ProspectListItem } from "@/features/prospects/queries";
import { WARM_THRESHOLD } from "@/features/prospects/warmth";
import {
  DISMISS_REASON_LABELS,
  PROSPECT_ROW_SOURCE_LABELS,
  type DismissReason,
} from "@/features/prospects/schemas";

const dateFormatter = new Intl.DateTimeFormat("nl-BE", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const hostOf = (url: string) =>
  url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "");

export function ProspectDetailsSheet({
  item,
  fit,
  busy,
  onOpenChange,
  onAdd,
  onDismiss,
  onRestore,
}: {
  item: ProspectListItem | null;
  fit?: Fit;
  busy: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (id: string) => void;
  onDismiss: (id: string, reason: DismissReason, note: string | null) => void;
  onRestore: (id: string) => void;
}) {
  return (
    <Sheet open={item !== null} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg data-[side=right]:sm:max-w-lg">
        {item && (
          <ProspectDetails
            item={item}
            fit={fit}
            busy={busy}
            onAdd={onAdd}
            onDismiss={onDismiss}
            onRestore={onRestore}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words">{children || "—"}</dd>
    </>
  );
}

function ProspectDetails({
  item: { prospect: p, searchName },
  fit,
  busy,
  onAdd,
  onDismiss,
  onRestore,
}: {
  item: ProspectListItem;
  fit?: Fit;
  busy: boolean;
  onAdd: (id: string) => void;
  onDismiss: (id: string, reason: DismissReason, note: string | null) => void;
  onRestore: (id: string) => void;
}) {
  const address = [
    p.addressLine1,
    p.addressLine2,
    [p.postalCode, p.city].filter(Boolean).join(" "),
    p.country,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <>
      <SheetHeader className="pr-10">
        <SheetTitle className="break-words text-lg">{p.name}</SheetTitle>
        <SheetDescription>
          {[p.category, `${PROSPECT_ROW_SOURCE_LABELS[p.source]}${searchName ? ` · ${searchName}` : ""}`]
            .filter(Boolean)
            .join(" · ")}
        </SheetDescription>
        <div className="flex flex-wrap items-center gap-2 pt-2">
          {p.status === "new" ? (
            <>
              <Button size="sm" disabled={busy} onClick={() => onAdd(p.id)}>
                <UserPlus className="size-4" />
                Add as lead
              </Button>
              <DismissMenu
                disabled={busy}
                onDismiss={(reason, note) => onDismiss(p.id, reason, note)}
                trigger={
                  <Button size="sm" variant="outline">
                    <X className="size-4" />
                    Dismiss
                  </Button>
                }
              />
            </>
          ) : p.status === "dismissed" ? (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onRestore(p.id)}>
              <RotateCcw className="size-4" />
              Restore
            </Button>
          ) : p.contactId ? (
            <Button size="sm" variant="outline" render={<Link href={`/contacts/${p.contactId}`} />}>
              Open lead
            </Button>
          ) : null}
          {p.status !== "dismissed" && (
            <Button size="sm" variant="outline" render={<Link href={`/leads/outreach/${p.id}`} />}>
              <Send className="size-4" />
              Outreach
            </Button>
          )}
          {p.mapsUrl && (
            <Button
              size="sm"
              variant="ghost"
              render={<a href={p.mapsUrl} target="_blank" rel="noreferrer" />}
            >
              <ExternalLink className="size-4" />
              {p.source === "google_places" ? "Google Maps" : "Source"}
            </Button>
          )}
        </div>
      </SheetHeader>

      <div className="flex flex-col gap-6 px-4 pb-6">
        {p.notes && (
          <section className="flex flex-col gap-1.5">
            <h3 className="text-muted-foreground text-xs font-medium">Description</h3>
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{p.notes}</p>
          </section>
        )}

        {p.status === "dismissed" && (p.dismissReason || p.dismissNote) && (
          <section className="flex flex-col gap-1.5">
            <h3 className="text-muted-foreground text-xs font-medium">Why you skipped it</h3>
            <p className="whitespace-pre-wrap text-sm">
              {[
                p.dismissReason && DISMISS_REASON_LABELS[p.dismissReason as DismissReason],
                p.dismissNote,
              ]
                .filter(Boolean)
                .join(" — ")}
            </p>
          </section>
        )}

        {p.warmth !== null && (
          <section className="flex flex-col gap-1.5">
            <h3 className="text-muted-foreground text-xs font-medium">
              Warmth {p.warmth}
              {p.warmth >= WARM_THRESHOLD ? " · warm" : ""}
            </h3>
            <ul className="flex flex-col gap-1">
              {(p.warmthReasons ?? []).map((r) => (
                <li key={r.text} className="flex items-start gap-1.5 text-sm">
                  {r.positive ? (
                    <ThumbsUp className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <ThumbsDown className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                  )}
                  {r.text}
                </li>
              ))}
            </ul>
          </section>
        )}

        {fit && (
          <section className="flex flex-col gap-1.5">
            <h3 className="text-muted-foreground text-xs font-medium">
              Fit {fit.score}%{fit.weak ? " · likely no fit" : ""}
            </h3>
            {fit.hints.length > 0 ? (
              <ul className="flex flex-col gap-1">
                {fit.hints.map((h) => (
                  <li key={h.text} className="flex items-start gap-1.5 text-sm">
                    {h.positive ? (
                      <ThumbsUp className="mt-0.5 size-3.5 shrink-0 text-emerald-600" />
                    ) : (
                      <ThumbsDown className="mt-0.5 size-3.5 shrink-0 text-amber-600" />
                    )}
                    {h.text}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-muted-foreground text-sm">
                Nothing stands out yet — dismiss with a reason to teach the finder.
              </p>
            )}
          </section>
        )}

        <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2 text-sm">
          <Row label="Website">
            {p.website ? (
              <a
                href={p.website}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 break-all hover:underline"
              >
                <Globe className="size-3.5 shrink-0" />
                {hostOf(p.website)}
              </a>
            ) : (
              <span className="text-amber-600 dark:text-amber-400">No website</span>
            )}
          </Row>
          <Row label="Email">
            {p.email && (
              <a href={`mailto:${p.email}`} className="inline-flex items-center gap-1.5 break-all hover:underline">
                <Mail className="size-3.5 shrink-0" />
                {p.email}
              </a>
            )}
          </Row>
          <Row label="Phone">
            {p.phone && (
              <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1.5 hover:underline">
                <Phone className="size-3.5 shrink-0" />
                {p.phone}
              </a>
            )}
          </Row>
          <Row label="Address">{address}</Row>
          <Row label="VAT">{p.vatNumber}</Row>
          <Row label="Founded">{p.foundedOn && dateFormatter.format(new Date(p.foundedOn))}</Row>
          <Row label="Found on">{dateFormatter.format(p.createdAt)}</Row>
        </dl>
      </div>
    </>
  );
}
