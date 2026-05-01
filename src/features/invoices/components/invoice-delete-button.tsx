"use client";

import { Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { softDeleteInvoiceAction } from "@/features/invoices/actions";

export function InvoiceDeleteButton({ id }: { id: string }) {
  const router = useRouter();
  const { execute, isExecuting } = useAction(softDeleteInvoiceAction, {
    onSuccess() {
      toast.success("Invoice moved to trash");
      router.push("/invoices");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <Button
      variant="ghost"
      size="sm"
      className="text-muted-foreground hover:text-destructive"
      disabled={isExecuting}
      onClick={() => {
        if (confirm("Move this invoice to trash?")) execute({ id });
      }}
    >
      <Trash2 className="size-4" />
      Delete
    </Button>
  );
}
