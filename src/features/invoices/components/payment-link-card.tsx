"use client";

import { Check, Copy, CreditCard, Trash2 } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  createStripePaymentLinkAction,
  revokeStripePaymentLinkAction,
} from "@/features/invoices/actions";

export function PaymentLinkCard({
  invoiceId,
  url,
  status,
  stripeConfigured,
}: {
  invoiceId: string;
  url: string | null;
  status: string;
  stripeConfigured: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const create = useAction(createStripePaymentLinkAction, {
    onSuccess({ data }) {
      if (data?.url) toast.success("Payment link created");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const revoke = useAction(revokeStripePaymentLinkAction, {
    onSuccess() {
      toast.success("Payment link revoked");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPaid = status === "paid";
  const isCancelled = status === "cancelled";
  const canCreate = stripeConfigured && !isPaid && !isCancelled;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <CreditCard className="size-4" />
          Online payment
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {!stripeConfigured ? (
          <p className="text-muted-foreground">
            Stripe is not configured. Set <code>STRIPE_SECRET_KEY</code> and{" "}
            <code>STRIPE_WEBHOOK_SECRET</code> to enable online payments.
          </p>
        ) : isPaid ? (
          <p className="text-emerald-700 dark:text-emerald-400">
            This invoice has been paid.
          </p>
        ) : url ? (
          <div className="space-y-2">
            <p className="text-muted-foreground">
              Share this link with your customer to collect payment via card,
              Bancontact, or SEPA.
            </p>
            <div className="bg-muted/50 flex items-center gap-2 rounded-md border p-2">
              <code className="flex-1 truncate font-mono text-xs">{url}</code>
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  await navigator.clipboard.writeText(url);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1500);
                }}
              >
                {copied ? (
                  <Check className="size-4" />
                ) : (
                  <Copy className="size-4" />
                )}
              </Button>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                render={
                  <a href={url} target="_blank" rel="noreferrer">
                    Open
                  </a>
                }
              />
              <Button
                size="sm"
                variant="ghost"
                disabled={revoke.isExecuting}
                onClick={() => revoke.execute({ id: invoiceId })}
              >
                <Trash2 className="size-4" />
                Revoke
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-muted-foreground">
              Generate a hosted Stripe checkout link to collect payment for
              this invoice.
            </p>
            <Button
              size="sm"
              disabled={!canCreate || create.isExecuting}
              onClick={() => create.execute({ id: invoiceId })}
            >
              <CreditCard className="size-4" />
              {create.isExecuting ? "Creating…" : "Create payment link"}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
