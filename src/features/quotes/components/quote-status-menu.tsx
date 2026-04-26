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
import { updateQuoteStatusAction } from "@/features/quotes/actions";
import {
  QUOTE_STATUSES,
  type QuoteStatus,
} from "@/features/quotes/schemas";
import { QUOTE_STATUS_LABELS } from "./status-badge";

export function QuoteStatusMenu({
  id,
  current,
}: {
  id: string;
  current: QuoteStatus;
}) {
  const { execute, isExecuting } = useAction(updateQuoteStatusAction, {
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
        {QUOTE_STATUSES.map((s) => (
          <DropdownMenuItem
            key={s}
            disabled={s === current}
            onSelect={() => execute({ id, status: s })}
          >
            {QUOTE_STATUS_LABELS[s]}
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
