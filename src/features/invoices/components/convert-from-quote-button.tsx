"use client";

import { Receipt } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { DatePicker } from "@/components/app/date-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { invoiceFromQuoteAction } from "@/features/invoices/actions";

function todayPlus(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function ConvertFromQuoteButton({
  quoteId,
  disabled,
}: {
  quoteId: string;
  disabled?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [dueDate, setDueDate] = useState(() => todayPlus(30));
  const [paymentTerms, setPaymentTerms] = useState("Net 30");

  const { execute, isExecuting } = useAction(invoiceFromQuoteAction, {
    onSuccess({ data }) {
      toast.success(`Invoice ${data?.number ?? ""} created`);
      setOpen(false);
      if (data?.id) router.push(`/invoices/${data.id}`);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm" disabled={disabled}>
            <Receipt className="size-4" />
            Convert to invoice
          </Button>
        }
      />
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Convert quote to invoice</DialogTitle>
          <DialogDescription>
            Lines, customer, and totals are copied from the quote. The new
            invoice starts as a draft.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field>
            <FieldLabel htmlFor="convert-due-date">Due date</FieldLabel>
            <DatePicker
              id="convert-due-date"
              value={dueDate}
              onChange={setDueDate}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="convert-payment-terms">
              Payment terms
            </FieldLabel>
            <Input
              id="convert-payment-terms"
              placeholder="Net 30"
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
            />
          </Field>
        </div>

        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => setOpen(false)}
            disabled={isExecuting}
          >
            Cancel
          </Button>
          <Button
            disabled={isExecuting}
            onClick={() => execute({ quoteId, dueDate, paymentTerms })}
          >
            {isExecuting ? "Creating…" : "Create invoice"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
