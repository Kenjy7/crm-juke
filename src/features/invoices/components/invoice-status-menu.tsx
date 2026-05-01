"use client";

import { ChevronDown } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { updateInvoiceStatusAction } from "@/features/invoices/actions";
import {
  INVOICE_STATUSES,
  type InvoiceStatus,
} from "@/features/invoices/schemas";
import { INVOICE_STATUS_LABELS } from "./status-badge";

export function InvoiceStatusMenu({
  id,
  current,
}: {
  id: string;
  current: InvoiceStatus;
}) {
  const { execute, isExecuting } = useAction(updateInvoiceStatusAction, {
    onSuccess() {
      toast.success("Status updated");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button variant="outline" size="sm" disabled={isExecuting}>
            Change status
            <ChevronDown className="size-4" />
          </Button>
        }
      />
      <DropdownMenuContent align="end">
        {INVOICE_STATUSES.map((s) => (
          <DropdownMenuItem
            key={s}
            disabled={s === current}
            onSelect={() => execute({ id, status: s })}
          >
            {INVOICE_STATUS_LABELS[s]}
            {s === current && (
              <span className="text-muted-foreground ml-auto text-xs">
                Current
              </span>
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
