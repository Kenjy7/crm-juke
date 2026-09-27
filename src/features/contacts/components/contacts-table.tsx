"use client";

import { Trash2, UserPlus } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import type { CompanyOption } from "@/features/companies/components/company-combobox";
import { bulkSoftDeleteContactsAction } from "@/features/contacts/actions";
import { ContactRowActions } from "@/features/contacts/components/contact-row-actions";
import type { ContactListItem } from "@/features/contacts/queries";
import { bulkSetLeadStatusAction } from "@/features/leads/actions";
import { LEAD_STATUSES, LEAD_STATUS_LABELS } from "@/features/leads/schemas";

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const fullName = (c: { firstName: string; lastName: string | null }) =>
  [c.firstName, c.lastName].filter(Boolean).join(" ");

export function ContactsTable({
  rows,
  companies,
}: {
  rows: ContactListItem[];
  companies: CompanyOption[];
}) {
  const sel = useSelection();
  const allIds = rows.map((r) => r.contact.id);
  const allChecked = allIds.length > 0 && allIds.every((id) => sel.has(id));
  const someChecked = !allChecked && allIds.some((id) => sel.has(id));

  const bulkDelete = useAction(bulkSoftDeleteContactsAction, {
    onSuccess({ data }) {
      toast.success(`${data?.count ?? 0} contacts moved to trash`);
      sel.clear();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const bulkLead = useAction(bulkSetLeadStatusAction, {
    onSuccess({ data }) {
      toast.success(`${data?.count ?? 0} contacts updated on the leads board`);
      sel.clear();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <>
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  checked={allChecked}
                  indeterminate={someChecked}
                  onCheckedChange={() => sel.toggleAll(allIds)}
                  aria-label="Select all"
                />
              </TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Phone</TableHead>
              <TableHead>Updated</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(({ contact: c, companyName }) => (
              <TableRow key={c.id} data-selected={sel.has(c.id)}>
                <TableCell>
                  <Checkbox
                    checked={sel.has(c.id)}
                    onCheckedChange={() => sel.toggle(c.id)}
                    aria-label={`Select ${fullName(c)}`}
                  />
                </TableCell>
                <TableCell className="font-medium">
                  <Link
                    href={`/contacts/${c.id}`}
                    className="hover:underline"
                  >
                    {fullName(c)}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {c.role || "—"}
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
                  {c.phone || "—"}
                </TableCell>
                <TableCell className="text-muted-foreground text-sm">
                  {dateFormatter.format(c.updatedAt)}
                </TableCell>
                <TableCell className="text-right">
                  <ContactRowActions contact={c} companies={companies} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <BulkActionBar count={sel.count} onClear={sel.clear}>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="ghost"
                size="sm"
                disabled={bulkLead.isExecuting}
                className="rounded-full"
              >
                <UserPlus className="size-4" />
                Mark as lead
              </Button>
            }
          />
          <DropdownMenuContent align="center" side="top">
            {LEAD_STATUSES.map((status) => (
              <DropdownMenuItem
                key={status}
                onClick={() =>
                  bulkLead.execute({ ids: [...sel.ids], status })
                }
              >
                {LEAD_STATUS_LABELS[status]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="ghost"
          size="sm"
          disabled={bulkDelete.isExecuting}
          className="text-muted-foreground hover:text-destructive rounded-full"
          onClick={() => {
            if (
              confirm(`Move ${sel.count} contact${sel.count === 1 ? "" : "s"} to trash?`) &&
              sel.count > 0
            ) {
              bulkDelete.execute({ ids: [...sel.ids] });
            }
          }}
        >
          <Trash2 className="size-4" />
          Delete
        </Button>
      </BulkActionBar>
    </>
  );
}
