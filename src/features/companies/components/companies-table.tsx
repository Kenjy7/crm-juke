"use client";

import { Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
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
import { bulkSoftDeleteCompaniesAction } from "@/features/companies/actions";
import { CompanyRowActions } from "@/features/companies/components/company-row-actions";
import { COUNTRY_NAMES } from "@/lib/countries";
import type { Company } from "@/lib/db/schema";

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export function CompaniesTable({ companies }: { companies: Company[] }) {
  const sel = useSelection();
  const allIds = companies.map((c) => c.id);
  const allChecked = allIds.length > 0 && allIds.every((id) => sel.has(id));
  const someChecked = !allChecked && allIds.some((id) => sel.has(id));

  const bulkDelete = useAction(bulkSoftDeleteCompaniesAction, {
    onSuccess({ data }) {
      toast.success(`${data?.count ?? 0} companies moved to trash`);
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
              <TableHead>Industry</TableHead>
              <TableHead>Location</TableHead>
              <TableHead>Updated</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {companies.map((c) => (
              <TableRow key={c.id} className="group" data-selected={sel.has(c.id)}>
                <TableCell>
                  <Checkbox
                    checked={sel.has(c.id)}
                    onCheckedChange={() => sel.toggle(c.id)}
                    aria-label={`Select ${c.name}`}
                  />
                </TableCell>
                <TableCell className="font-medium">
                  <Link
                    href={`/companies/${c.id}`}
                    className="hover:underline"
                  >
                    {c.name}
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {c.industry ? (
                    <Badge variant="secondary" className="font-normal">
                      {c.industry}
                    </Badge>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {[c.city, c.country ? COUNTRY_NAMES[c.country] ?? c.country : null]
                    .filter(Boolean)
                    .join(", ") || "—"}
                </TableCell>
                <TableCell className="text-muted-foreground text-sm">
                  {dateFormatter.format(c.updatedAt)}
                </TableCell>
                <TableCell className="text-right">
                  <CompanyRowActions company={c} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <BulkActionBar count={sel.count} onClear={sel.clear}>
        <Button
          variant="ghost"
          size="sm"
          disabled={bulkDelete.isExecuting}
          className="text-muted-foreground hover:text-destructive rounded-full"
          onClick={() => {
            if (
              confirm(`Move ${sel.count} compan${sel.count === 1 ? "y" : "ies"} to trash?`) &&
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
