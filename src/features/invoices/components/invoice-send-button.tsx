"use client";

import { Send } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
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
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { sendInvoiceAction } from "@/features/invoices/actions";

export function InvoiceSendButton({
  invoiceId,
  invoiceNumber,
  defaultTo,
  defaultSubject,
  defaultBody,
  emailConfigured,
}: {
  invoiceId: string;
  invoiceNumber: string;
  defaultTo: string;
  defaultSubject: string;
  defaultBody: string;
  emailConfigured: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState(defaultTo);
  const [subject, setSubject] = useState(defaultSubject);
  const [body, setBody] = useState(defaultBody);

  const { execute, isExecuting, result } = useAction(sendInvoiceAction, {
    onSuccess() {
      toast.success(`Invoice ${invoiceNumber} sent`);
      setOpen(false);
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const fieldErrors = result.validationErrors?.fieldErrors;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm" disabled={!emailConfigured}>
            <Send className="size-4" />
            Send
          </Button>
        }
      />
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Send invoice {invoiceNumber}</DialogTitle>
          <DialogDescription>
            The PDF will be attached. Status moves to &ldquo;Sent&rdquo; if it
            was a draft.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <Field data-invalid={!!fieldErrors?.to}>
            <FieldLabel htmlFor="send-to">To *</FieldLabel>
            <Input
              id="send-to"
              type="email"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder="customer@example.com"
            />
            <FieldError>{fieldErrors?.to?.[0]}</FieldError>
          </Field>
          <Field data-invalid={!!fieldErrors?.subject}>
            <FieldLabel htmlFor="send-subject">Subject *</FieldLabel>
            <Input
              id="send-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
            <FieldError>{fieldErrors?.subject?.[0]}</FieldError>
          </Field>
          <Field data-invalid={!!fieldErrors?.body}>
            <FieldLabel htmlFor="send-body">Message *</FieldLabel>
            <Textarea
              id="send-body"
              rows={8}
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
            <FieldError>{fieldErrors?.body?.[0]}</FieldError>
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
            onClick={() => execute({ id: invoiceId, to, subject, body })}
          >
            {isExecuting ? "Sending…" : "Send"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
