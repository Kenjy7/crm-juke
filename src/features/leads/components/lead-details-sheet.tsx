"use client";

import { ExternalLink, Mail, Phone } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  FIELD_LABELS,
  type LeadFormField,
} from "@/features/lead-forms/schemas";
import { LeadActionsMenu } from "@/features/leads/components/lead-actions-menu";
import { LeadStatusBadge } from "@/features/leads/components/lead-status-badge";
import { SequenceBadge } from "@/features/outreach/components/sequence-badge";
import type { LeadListItem } from "@/features/leads/queries";
import type { LeadStatus } from "@/features/leads/schemas";

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

// Submission fields already shown in the contact block above.
const SHOWN_ELSEWHERE = new Set<string>([
  "first_name",
  "last_name",
  "email",
  "phone",
  "company_name",
  "message",
]);

export function LeadDetailsSheet({
  lead,
  onOpenChange,
}: {
  lead: LeadListItem | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={lead !== null} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg data-[side=right]:sm:max-w-lg">
        {lead && <LeadDetails lead={lead} />}
      </SheetContent>
    </Sheet>
  );
}

function LeadDetails({ lead }: { lead: LeadListItem }) {
  const { contact: c, companyName, formName, submission, outreach } = lead;
  const name = [c.firstName, c.lastName].filter(Boolean).join(" ");
  const status = (c.leadStatus ?? "new") as LeadStatus;
  const message = submission?.message?.trim();
  const extra = Object.entries(submission ?? {}).filter(
    ([key, value]) => value && !SHOWN_ELSEWHERE.has(key),
  );

  return (
    <>
      <SheetHeader className="pr-10">
        <SheetTitle className="break-words text-lg">{name}</SheetTitle>
        <SheetDescription>
          {c.leadSource ?? formName ?? "Lead"} ·{" "}
          {dateFormatter.format(c.createdAt)}
        </SheetDescription>
        <div className="flex items-center gap-2 pt-1">
          <LeadStatusBadge status={status} />
          {outreach && <SequenceBadge summary={outreach} />}
          <div className="ml-auto">
            <LeadActionsMenu id={c.id} name={name} status={status} />
          </div>
        </div>
      </SheetHeader>

      <div className="flex flex-col gap-6 px-4 pb-6">
        <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Company</dt>
          <dd className="break-words">
            {c.companyId && companyName ? (
              <Link
                href={`/companies/${c.companyId}`}
                className="hover:underline"
              >
                {companyName}
              </Link>
            ) : (
              "—"
            )}
          </dd>
          <dt className="text-muted-foreground">Email</dt>
          <dd className="break-all">
            {c.email ? (
              <a
                href={`mailto:${c.email}`}
                className="inline-flex items-center gap-1.5 hover:underline"
              >
                <Mail className="size-3.5 shrink-0" />
                {c.email}
              </a>
            ) : (
              "—"
            )}
          </dd>
          <dt className="text-muted-foreground">Phone</dt>
          <dd className="break-words">
            {c.phone ? (
              <a
                href={`tel:${c.phone}`}
                className="inline-flex items-center gap-1.5 hover:underline"
              >
                <Phone className="size-3.5 shrink-0" />
                {c.phone}
              </a>
            ) : (
              "—"
            )}
          </dd>
          {outreach && (
            <>
              <dt className="text-muted-foreground">Contact moments</dt>
              <dd>
                {outreach.contactMoments}
                {outreach.lastContactAt &&
                  ` · last ${dateFormatter.format(outreach.lastContactAt)}`}
              </dd>
            </>
          )}
          {extra.map(([key, value]) => (
            <Row
              key={key}
              label={FIELD_LABELS[key as LeadFormField] ?? key}
              value={value}
            />
          ))}
        </dl>

        {message && (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">Message</h3>
            <p className="bg-muted/40 whitespace-pre-wrap break-words rounded-md border p-3 text-sm">
              {message}
            </p>
          </section>
        )}

        <Button
          variant="outline"
          render={<Link href={`/contacts/${c.id}`} />}
        >
          <ExternalLink className="size-4" />
          Open full contact
        </Button>
      </div>
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="break-words whitespace-pre-wrap">{value}</dd>
    </>
  );
}
