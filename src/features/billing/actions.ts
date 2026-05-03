"use server";

import { count, eq } from "drizzle-orm";
import { z } from "zod";
import { env } from "@/env";
import {
  workspaceMembers,
  workspaceSubscriptions,
  workspaces,
} from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import { getStripe } from "@/lib/stripe";
import { startCheckoutSchema } from "./schemas";
import {
  ensureStripeCustomer,
  isBillingConfigured,
  priceIdForTier,
} from "./stripe-helpers";

const TRIAL_DAYS = 14;

/**
 * Begin a Stripe checkout for the given tier. Returns a hosted URL the
 * caller should `window.location` to. The seat count is locked to the
 * current member count at start; Stripe portal can add more after.
 */
export const createCheckoutSessionAction = workspaceActionClient
  .inputSchema(startCheckoutSchema)
  .action(async ({ parsedInput, ctx }): Promise<{ url: string }> => {
    if (ctx.role !== "owner") {
      throw new ActionError("Only the workspace owner can change billing");
    }
    if (!isBillingConfigured()) {
      throw new ActionError(
        "Billing is not configured. Set STRIPE_SECRET_KEY and price IDs.",
      );
    }

    const priceId = priceIdForTier(parsedInput.tier);
    if (!priceId) throw new ActionError("Unknown tier");

    // Look up the workspace + existing subscription mirror in one trip.
    const [workspace] = await ctx.db
      .select({
        id: workspaces.id,
        name: workspaces.name,
        existingCustomerId: workspaceSubscriptions.stripeCustomerId,
      })
      .from(workspaces)
      .leftJoin(
        workspaceSubscriptions,
        eq(workspaceSubscriptions.workspaceId, workspaces.id),
      )
      .where(eq(workspaces.id, ctx.workspaceId))
      .limit(1);

    if (!workspace) throw new ActionError("Workspace not found");

    const [memberCount] = await ctx.db
      .select({ value: count() })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.workspaceId, ctx.workspaceId));
    const seats = Math.max(1, memberCount?.value ?? 1);

    const { data: authUser } = await ctx.supabase.auth.getUser();
    const ownerEmail = authUser.user?.email ?? "";
    const customerId = await ensureStripeCustomer({
      existingCustomerId: workspace.existingCustomerId,
      workspaceId: ctx.workspaceId,
      workspaceName: workspace.name,
      ownerEmail,
    });

    const stripe = getStripe();
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      client_reference_id: ctx.workspaceId,
      line_items: [{ price: priceId, quantity: seats }],
      // Trial only when this workspace hasn't been on Stripe before. Repeat
      // checkouts (e.g. plan upgrades) skip the trial — Stripe blocks
      // double-trials on the same customer anyway.
      subscription_data: workspace.existingCustomerId
        ? { metadata: { workspaceId: ctx.workspaceId } }
        : {
            trial_period_days: TRIAL_DAYS,
            metadata: { workspaceId: ctx.workspaceId },
          },
      allow_promotion_codes: true,
      automatic_tax: { enabled: true },
      tax_id_collection: { enabled: true },
      billing_address_collection: "required",
      metadata: { workspaceId: ctx.workspaceId, tier: parsedInput.tier },
      success_url: `${env.NEXT_PUBLIC_APP_URL}/settings/billing?checkout=success`,
      cancel_url: `${env.NEXT_PUBLIC_APP_URL}/settings/billing?checkout=cancelled`,
    });

    if (!session.url) throw new ActionError("Stripe did not return a URL");
    return { url: session.url };
  });

/**
 * Open Stripe's billing portal so the customer can change card, update
 * seats, switch plans, or cancel. We never replicate that UI ourselves.
 */
export const openBillingPortalAction = workspaceActionClient
  .inputSchema(z.object({}))
  .action(async ({ ctx }): Promise<{ url: string }> => {
    if (ctx.role !== "owner") {
      throw new ActionError("Only the workspace owner can manage billing");
    }
    if (!isBillingConfigured()) {
      throw new ActionError("Billing is not configured");
    }

    const [sub] = await ctx.db
      .select({ stripeCustomerId: workspaceSubscriptions.stripeCustomerId })
      .from(workspaceSubscriptions)
      .where(eq(workspaceSubscriptions.workspaceId, ctx.workspaceId))
      .limit(1);

    if (!sub?.stripeCustomerId) {
      throw new ActionError(
        "No Stripe customer yet — start a subscription first.",
      );
    }

    const stripe = getStripe();
    const portal = await stripe.billingPortal.sessions.create({
      customer: sub.stripeCustomerId,
      return_url: `${env.NEXT_PUBLIC_APP_URL}/settings/billing`,
    });

    return { url: portal.url };
  });
