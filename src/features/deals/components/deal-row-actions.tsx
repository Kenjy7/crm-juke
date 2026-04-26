"use client";

import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { CompanyOption } from "@/features/companies/components/company-combobox";
import type { ContactSelectOption } from "@/features/contacts/queries";
import { softDeleteDealAction } from "@/features/deals/actions";
import { DealFormDialog } from "@/features/deals/components/deal-form-dialog";
import type { Deal } from "@/lib/db/schema";

export function DealRowActions({
  deal,
  companies,
  contacts,
}: {
  deal: Deal;
  companies: CompanyOption[];
  contacts: ContactSelectOption[];
}) {
  const [editOpen, setEditOpen] = useState(false);

  const del = useAction(softDeleteDealAction, {
    onSuccess() {
      toast.success("Deal moved to trash");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="ghost" size="icon" className="size-8">
              <MoreHorizontal className="size-4" />
              <span className="sr-only">Actions</span>
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditOpen(true)}>
            <Pencil className="size-4" />
            Edit
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={del.isExecuting}
            onSelect={() => del.execute({ id: deal.id })}
          >
            <Trash2 className="size-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <DealFormDialog
        mode="edit"
        deal={deal}
        companies={companies}
        contacts={contacts}
        open={editOpen}
        onOpenChange={setEditOpen}
      />
    </>
  );
}
