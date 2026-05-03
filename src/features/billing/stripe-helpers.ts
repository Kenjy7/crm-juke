import "server-only";
import type Stripe from "stripe";
import { env } from "@/env";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import type { BillingTier } from "./schemas";

/**
 * Map our internal tier name → the Stripe Price ID. Configured per env so
 * test-mode prices don't bleed into prod.
 */
export function priceIdForTier(tier: BillingTier): string | null {
  if (tier === "starter") return env.STRIPE_PRICE_STARTER ?? null;
  if (tier === "pro") return env.STRIPE_PRICE_PRO ?? null;
  return null;
}

/**
 * Inverse: Stripe Price ID → our tier. Used by the webhook handler to
 * write back the right tier when subscriptions change.
 */
export function tierForPriceId(priceId: string): BillingTier | null {
  if (priceId === env.STRIPE_PRICE_STARTER) return "starter";
  if (priceId === env.STRIPE_PRICE_PRO) return "pro";
  return null;
}

export function isBillingConfigured(): boolean {
  return (
    isStripeConfigured() &&
    Boolean(env.STRIPE_PRICE_STARTER && env.STRIPE_PRICE_PRO)
  );
}

/**
 * Find or create the Stripe customer for a workspace. Idempotent:
 * once a customer is associated with the workspace, subsequent calls
 * return the same customer ID.
 */
export async function ensureStripeCustomer(opts: {
  existingCustomerId: string | null;
  workspaceId: string;
  workspaceName: string;
  ownerEmail: string;
}): Promise<string> {
  const stripe = getStripe();

  if (opts.existingCustomerId) {
    // Sanity check the customer still exists; Stripe occasionally
    // soft-deletes test customers.
    try {
      const c = await stripe.customers.retrieve(opts.existingCustomerId);
      if (!c.deleted) return c.id;
    } catch {
      /* fall through to create a new one */
    }
  }

  const created = await stripe.customers.create({
    email: opts.ownerEmail,
    name: opts.workspaceName,
    metadata: { workspaceId: opts.workspaceId },
  });
  return created.id;
}

// Our enum mirrors most of Stripe's lifecycle states. "paused" is newer
// (2026-04 API) and we map it to "past_due" — both mean "active but
// don't ship features yet".
type LocalStatus =
  | "trialing"
  | "active"
  | "past_due"
  | "canceled"
  | "unpaid"
  | "incomplete"
  | "incomplete_expired";

function mapStatus(stripeStatus: string): LocalStatus {
  switch (stripeStatus) {
    case "trialing":
    case "active":
    case "canceled":
    case "unpaid":
    case "incomplete":
    case "incomplete_expired":
      return stripeStatus;
    case "past_due":
    case "paused":
      return "past_due";
    default:
      return "incomplete";
  }
}

/**
 * `current_period_end` lived on `Subscription` itself in Stripe API <=
 * 2025-x and moved onto each subscription item in 2026-04. Read both
 * locations so the snapshot keeps working across version bumps.
 */
function readPeriodEnd(sub: Stripe.Subscription): number | null {
  const topLevel = (sub as unknown as { current_period_end?: unknown })
    .current_period_end;
  if (typeof topLevel === "number") return topLevel;

  const item = sub.items.data[0] as unknown as {
    current_period_end?: unknown;
  };
  return typeof item?.current_period_end === "number"
    ? item.current_period_end
    : null;
}

export type SubscriptionSnapshot = {
  status: LocalStatus;
  priceId: string | null;
  seats: number;
  currentPeriodEnd: Date | null;
  trialEnd: Date | null;
  cancelAtPeriodEnd: boolean;
};

/**
 * Pull the relevant fields off a Stripe subscription in a shape that
 * matches our `workspace_subscriptions` columns 1:1.
 */
export function snapshotSubscription(
  sub: Stripe.Subscription,
): SubscriptionSnapshot {
  const item = sub.items.data[0];
  const periodEnd = readPeriodEnd(sub);
  return {
    status: mapStatus(sub.status),
    priceId: item?.price.id ?? null,
    seats: item?.quantity ?? 1,
    currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000) : null,
    trialEnd: sub.trial_end ? new Date(sub.trial_end * 1000) : null,
    cancelAtPeriodEnd: sub.cancel_at_period_end,
  };
}
