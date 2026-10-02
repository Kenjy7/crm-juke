"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { LeadDetailsSheet } from "@/features/leads/components/lead-details-sheet";
import { LeadActionsMenu } from "@/features/leads/components/lead-actions-menu";
import { LeadStatusBadge } from "@/features/leads/components/lead-status-badge";
import { SequenceBadge } from "@/features/outreach/components/sequence-badge";
import type { LeadListItem } from "@/features/leads/queries";
import type { LeadStatus } from "@/features/leads/schemas";

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export function LeadsTable({ rows }: { rows: LeadListItem[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const openLead = rows.find((r) => r.contact.id === openId) ?? null;

  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Outreach</TableHead>
            <TableHead>Company</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Created</TableHead>
            <TableHead className="w-12" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ contact: c, companyName, formName, outreach }) => {
            const name = [c.firstName, c.lastName].filter(Boolean).join(" ");
            return (
              <TableRow key={c.id}>
                <TableCell className="font-medium">
                  <button
                    type="button"
                    onClick={() => setOpenId(c.id)}
                    className="text-left hover:underline"
                  >
                    {name}
                  </button>
                </TableCell>
                <TableCell>
                  {c.leadStatus && (
                    <LeadStatusBadge status={c.leadStatus as LeadStatus} />
                  )}
                </TableCell>
                <TableCell>
                  {outreach ? (
                    <SequenceBadge summary={outreach} />
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {c.companyId && companyName ? (
                    <Link
                      href={`/companies/${c.companyId}`}
                      className="hover:text-foreground hover:underline"
                    >
                      {companyName}
                    </Link>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {c.email ? (
                    <a
                      href={`mailto:${c.email}`}
                      className="hover:text-foreground hover:underline"
                    >
                      {c.email}
                    </a>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {c.leadSource ?? formName ?? "—"}
                </TableCell>
                <TableCell className="text-muted-foreground tabular-nums">
                  {dateFormatter.format(c.createdAt)}
                </TableCell>
                <TableCell>
                  <LeadActionsMenu
                    id={c.id}
                    name={name}
                    status={(c.leadStatus ?? "new") as LeadStatus}
                  />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <LeadDetailsSheet
        lead={openLead}
        onOpenChange={(open) => {
          if (!open) setOpenId(null);
        }}
      />
    </div>
  );
}
