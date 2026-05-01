"use client";

import { Receipt } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { invoiceFromHoursAction } from "@/features/invoices/actions";

export function InvoiceFromHoursButton({
  dealId,
  unbilledMinutes,
}: {
  dealId: string;
  unbilledMinutes: number;
}) {
  const router = useRouter();

  const { execute, isExecuting } = useAction(invoiceFromHoursAction, {
    onSuccess({ data }) {
      toast.success(
        `Invoice ${data?.number ?? ""} created from ${data?.entryCount ?? 0} entries`,
      );
      if (data?.id) router.push(`/invoices/${data.id}`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  if (unbilledMinutes === 0) return null;

  const h = Math.floor(unbilledMinutes / 60);
  const m = unbilledMinutes % 60;
  const label = m === 0 ? `${h}h` : `${h}h ${m}m`;

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={isExecuting}
      onClick={() => {
        if (
          confirm(
            `Create a draft invoice from ${label} of unbilled time?`,
          )
        ) {
          execute({ dealId });
        }
      }}
    >
      <Receipt className="size-4" />
      Invoice {label}
    </Button>
  );
}
