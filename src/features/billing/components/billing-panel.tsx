"use client";

import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Sparkles,
} from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  createCheckoutSessionAction,
  openBillingPortalAction,
} from "@/features/billing/actions";
import type {
  CurrentSubscription,
  SubscriptionStanding,
} from "@/features/billing/queries";
import {
  BILLING_TIERS,
  type BillingTier,
  TIER_LABELS,
  TIER_PRICES,
} from "@/features/billing/schemas";

const TIER_FEATURES: Record<BillingTier, string[]> = {
  starter: [
    "Unlimited records (companies, contacts, deals, tasks)",
    "Quotes + invoices with BTW logic",
    "VIES + Peppol-readiness",
    "CSV import / export",
    "AI summaries (bring your own Claude key)",
  ],
  pro: [
    "Everything in Starter",
    "Recurring invoices + Stripe payment links",
    "Workflow automations + lead forms",
    "Apollo enrichment",
    "AI email drafter (we provide Claude)",
    "API keys + webhooks",
  ],
};

export function BillingPanel({
  subscription,
  standing,
  isOwner,
  billingConfigured,
}: {
  subscription: CurrentSubscription;
  standing: SubscriptionStanding;
  isOwner: boolean;
  billingConfigured: boolean;
}) {
  const startCheckout = useAction(createCheckoutSessionAction, {
    onSuccess({ data }) {
      if (data?.url) window.location.href = data.url;
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const openPortal = useAction(openBillingPortalAction, {
    onSuccess({ data }) {
      if (data?.url) window.location.href = data.url;
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const currentTier = (subscription?.tier ?? "trial") as
    | "trial"
    | BillingTier;

  return (
    <div className="space-y-6">
      <StatusCard standing={standing} subscription={subscription} />

      <div className="grid gap-4 sm:grid-cols-2">
        {BILLING_TIERS.map((tier) => {
          const isCurrent = currentTier === tier;
          const features = TIER_FEATURES[tier];
          return (
            <Card
              key={tier}
              className={
                isCurrent
                  ? "from-primary/5 to-accent/10 ring-primary/30 bg-gradient-to-br ring-1"
                  : ""
              }
            >
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-lg">
                    {TIER_LABELS[tier]}
                  </CardTitle>
                  {isCurrent && (
                    <span className="bg-primary text-primary-foreground rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
                      Current
                    </span>
                  )}
                </div>
                <CardDescription className="text-base">
                  <span className="text-foreground font-mono text-2xl font-semibold tabular-nums">
                    €{TIER_PRICES[tier].eur}
                  </span>
                  <span className="text-muted-foreground ml-1 text-sm">
                    / user / month
                  </span>
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <ul className="space-y-1.5 text-sm">
                  {features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <CheckCircle2 className="text-primary mt-0.5 size-4 shrink-0" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
                {!isOwner ? (
                  <p className="text-muted-foreground text-xs">
                    Only the workspace owner can change billing.
                  </p>
                ) : !billingConfigured ? (
                  <p className="text-muted-foreground text-xs">
                    Billing is not yet configured on this server.
                  </p>
                ) : isCurrent ? (
                  <Button
                    variant="outline"
                    className="w-full"
                    disabled={openPortal.isExecuting}
                    onClick={() => openPortal.execute({})}
                  >
                    Manage in Stripe
                    <ExternalLink className="size-4" />
                  </Button>
                ) : (
                  <Button
                    className="w-full"
                    disabled={startCheckout.isExecuting}
                    onClick={() => startCheckout.execute({ tier })}
                  >
                    {subscription
                      ? `Switch to ${TIER_LABELS[tier]}`
                      : `Start with ${TIER_LABELS[tier]}`}
                    <Sparkles className="size-4" />
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function StatusCard({
  standing,
  subscription,
}: {
  standing: SubscriptionStanding;
  subscription: CurrentSubscription;
}) {
  if (standing.state === "trialing") {
    const days = standing.trialEndsAt
      ? Math.max(
          0,
          Math.ceil(
            (standing.trialEndsAt.getTime() - Date.now()) / 86_400_000,
          ),
        )
      : null;
    return (
      <Card className="border-primary/30 from-primary/5 bg-gradient-to-br">
        <CardHeader>
          <CardTitle className="text-base">
            Trial — {days ?? "—"} {days === 1 ? "day" : "days"} left
          </CardTitle>
          <CardDescription>
            You&apos;re on the {subscription
              ? TIER_LABELS[subscription.tier as BillingTier] ?? "Starter"
              : "Starter"}{" "}
            trial. After it ends you&apos;ll be billed at the per-seat price
            below. Cancel any time from the Stripe portal — no charges if
            you cancel during the trial.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (standing.state === "past_due") {
    return (
      <Card className="border-amber-500/30 bg-amber-500/5">
        <CardHeader>
          <CardTitle className="text-amber-700 dark:text-amber-400 inline-flex items-center gap-2 text-base">
            <AlertCircle className="size-4" />
            Payment failed
          </CardTitle>
          <CardDescription>
            Stripe couldn&apos;t collect your last payment. Update your card
            to keep your workspace active. We&apos;ll retry for the next
            three weeks before the workspace is paused.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (standing.state === "canceled") {
    return (
      <Card className="border-rose-500/30 bg-rose-500/5">
        <CardHeader>
          <CardTitle className="text-rose-700 dark:text-rose-400 text-base">
            Subscription canceled
          </CardTitle>
          <CardDescription>
            Your workspace will be paused after the current period.
            You can re-subscribe below — your data is kept for 30 days
            after cancellation.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (standing.state === "active" && subscription) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {TIER_LABELS[subscription.tier as BillingTier] ?? "Active"}
          </CardTitle>
          <CardDescription>
            {subscription.seats}{" "}
            {subscription.seats === 1 ? "seat" : "seats"} ·{" "}
            {subscription.cancelAtPeriodEnd
              ? `Cancels on ${subscription.currentPeriodEndsAt?.toLocaleDateString("en-GB") ?? "the period end"}`
              : `Renews on ${subscription.currentPeriodEndsAt?.toLocaleDateString("en-GB") ?? "the period end"}`}
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">No active subscription</CardTitle>
        <CardDescription>
          Pick a plan below to start. Every plan begins with a 14-day free
          trial — no card up front.
        </CardDescription>
      </CardHeader>
    </Card>
  );
}
