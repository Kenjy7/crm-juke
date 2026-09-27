"use client";

import { ChevronDown, Trash2, TrendingUp } from "lucide-react";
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
import type { ContactSelectOption } from "@/features/contacts/queries";
import type { MemberSelectOption } from "@/features/members/queries";
import {
  bulkSoftDeleteDealsAction,
  bulkUpdateDealStageAction,
} from "@/features/deals/actions";
import { DealRowActions } from "@/features/deals/components/deal-row-actions";
import {
  STAGE_LABELS,
  StageBadge,
} from "@/features/deals/components/stage-badge";
import { TagList } from "@/features/tags/components/tag-badge";

type TagInfo = { id: string; name: string; color: string };
import type { DealListItem } from "@/features/deals/queries";
import { DEAL_STAGES, type DealStage } from "@/features/deals/schemas";
import { formatCents, formatDate, formatDateString } from "@/lib/format";

const fullName = (first: string | null, last: string | null) =>
  [first, last].filter(Boolean).join(" ");

export function DealsTable({
  rows,
  companies,
  contacts,
  members = [],
  tagsByDeal,
}: {
  rows: DealListItem[];
  companies: CompanyOption[];
  contacts: ContactSelectOption[];
  members?: MemberSelectOption[];
  tagsByDeal?: Map<string, TagInfo[]>;
}) {
  const sel = useSelection();
  const allIds = rows.map((r) => r.deal.id);
  const allChecked = allIds.length > 0 && allIds.every((id) => sel.has(id));
  const someChecked = !allChecked && allIds.some((id) => sel.has(id));

  const bulkDelete = useAction(bulkSoftDeleteDealsAction, {
    onSuccess({ data }) {
      toast.success(`${data?.count ?? 0} deals moved to trash`);
      sel.clear();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const bulkStage = useAction(bulkUpdateDealStageAction, {
    onSuccess({ data }) {
      toast.success(`${data?.count ?? 0} deals updated`);
      sel.clear();
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isExecuting = bulkDelete.isExecuting || bulkStage.isExecuting;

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
              <TableHead>Title</TableHead>
              <TableHead>Stage</TableHead>
              <TableHead>Value</TableHead>
              <TableHead>Company</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Close date</TableHead>
              <TableHead>Updated</TableHead>
              <TableHead className="w-12" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(
              ({ deal: d, companyName, contactFirstName, contactLastName }) => (
                <TableRow key={d.id} data-selected={sel.has(d.id)}>
                  <TableCell>
                    <Checkbox
                      checked={sel.has(d.id)}
                      onCheckedChange={() => sel.toggle(d.id)}
                      aria-label={`Select ${d.title}`}
                    />
                  </TableCell>
                  <TableCell className="font-medium">
                    <div className="flex flex-col gap-1">
                      <Link href={`/deals/${d.id}`} className="hover:underline">
                        {d.title}
                      </Link>
                      {tagsByDeal && tagsByDeal.has(d.id) && (
                        <TagList
                          items={tagsByDeal.get(d.id) ?? []}
                          size="xs"
                          max={4}
                        />
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <StageBadge stage={d.stage} />
                  </TableCell>
                  <TableCell className="font-mono tabular-nums">
                    {formatCents(d.valueCents, d.currency)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {d.companyId && companyName ? (
                      <Link
                        href={`/companies/${d.companyId}`}
                        className="hover:text-foreground hover:underline"
                      >
                        {companyName}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {d.contactId && contactFirstName ? (
                      <Link
                        href={`/contacts/${d.contactId}`}
                        className="hover:text-foreground hover:underline"
                      >
                        {fullName(contactFirstName, contactLastName)}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDateString(d.expectedCloseDate) ?? "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {formatDate(d.updatedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <DealRowActions
                      deal={d}
                      companies={companies}
                      contacts={contacts}
                      members={members}
                    />
                  </TableCell>
                </TableRow>
              ),
            )}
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
                disabled={isExecuting}
                className="rounded-full"
              >
                <TrendingUp className="size-4" />
                Set stage
                <ChevronDown className="size-4" />
              </Button>
            }
          />
          <DropdownMenuContent align="end" side="top">
            {DEAL_STAGES.map((stage) => (
              <DropdownMenuItem
                key={stage}
                onClick={() =>
                  bulkStage.execute({
                    ids: [...sel.ids],
                    stage: stage as DealStage,
                  })
                }
              >
                {STAGE_LABELS[stage]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="ghost"
          size="sm"
          disabled={isExecuting}
          className="text-muted-foreground hover:text-destructive rounded-full"
          onClick={() => {
            if (
              confirm(`Move ${sel.count} deal(s) to trash?`) &&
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
