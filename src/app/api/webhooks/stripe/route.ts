import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { env } from "@/env";
import { db } from "@/lib/db";
import {
  invoices,
  notifications,
  workspaceMembers,
  workspaceSubscriptions,
} from "@/lib/db/schema";
import { logActivity } from "@/lib/activity";
import { getStripe } from "@/lib/stripe";
import { fireTrigger } from "@/features/automations/engine";
import {
  snapshotSubscription,
  tierForPriceId,
} from "@/features/billing/stripe-helpers";

// Stripe webhooks need the raw request body to verify signatures, and they
// run server-side only — never cache or prerender.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Mirror a Stripe subscription into `workspace_subscriptions`. Stays the
 * source-of-truth for which tier the workspace can use without us having
 * to hit Stripe on every request. Idempotent: same input = same output.
 */
async function syncSubscriptionToWorkspace(opts: {
  workspaceId: string;
  customerId: string;
  subscription: Stripe.Subscription;
}) {
  const snap = snapshotSubscription(opts.subscription);
  const tier = snap.priceId ? tierForPriceId(snap.priceId) : null;

  await db
    .insert(workspaceSubscriptions)
    .values({
      workspaceId: opts.workspaceId,
      tier: tier ?? "trial",
      status: snap.status,
      stripeCustomerId: opts.customerId,
      stripeSubscriptionId: opts.subscription.id,
      stripePriceId: snap.priceId,
      seats: snap.seats,
      trialEndsAt: snap.trialEnd,
      currentPeriodEndsAt: snap.currentPeriodEnd,
      cancelAtPeriodEnd: snap.cancelAtPeriodEnd,
    })
    .onConflictDoUpdate({
      target: workspaceSubscriptions.workspaceId,
      set: {
        tier: tier ?? "trial",
        status: snap.status,
        stripeCustomerId: opts.customerId,
        stripeSubscriptionId: opts.subscription.id,
        stripePriceId: snap.priceId,
        seats: snap.seats,
        trialEndsAt: snap.trialEnd,
        currentPeriodEndsAt: snap.currentPeriodEnd,
        cancelAtPeriodEnd: snap.cancelAtPeriodEnd,
      },
    });
}

/**
 * Resolve the workspace ID a Stripe subscription belongs to. We stamp it
 * in subscription metadata at checkout time, but fall back to the customer
 * row in our DB so manual portal-driven changes still work.
 */
async function workspaceIdForSubscription(
  sub: Stripe.Subscription,
): Promise<string | null> {
  const meta = sub.metadata?.workspaceId;
  if (meta) return meta;

  const customerId =
    typeof sub.customer === "string" ? sub.customer : sub.customer.id;

  const [row] = await db
    .select({ workspaceId: workspaceSubscriptions.workspaceId })
    .from(workspaceSubscriptions)
    .where(eq(workspaceSubscriptions.stripeCustomerId, customerId))
    .limit(1);

  return row?.workspaceId ?? null;
}

async function markInvoicePaid(opts: {
  invoiceId: string;
  workspaceId: string;
  paymentIntentId: string | null;
  invoiceNumber?: string;
}) {
  // Webhooks don't run in a user session, so we use the admin db client and
  // scope updates explicitly by workspaceId. We still do the activity log
  // and notifications via the admin client (no actor).
  const [row] = await db
    .update(invoices)
    .set({
      status: "paid",
      paidAt: new Date(),
      stripePaymentIntentId: opts.paymentIntentId,
    })
    .where(
      and(
        eq(invoices.id, opts.invoiceId),
        eq(invoices.workspaceId, opts.workspaceId),
        isNull(invoices.deletedAt),
      ),
    )
    .returning({ id: invoices.id, number: invoices.number });

  if (!row) return;

  await logActivity(db, {
    workspaceId: opts.workspaceId,
    actorId: null,
    verb: "stage_changed",
    objectType: "invoice",
    objectId: row.id,
    metadata: {
      number: row.number,
      from: "sent",
      to: "paid",
      via: "stripe",
    },
  });

  // Notify all workspace members.
  const members = await db
    .select({ userId: workspaceMembers.userId })
    .from(workspaceMembers)
    .where(eq(workspaceMembers.workspaceId, opts.workspaceId));

  if (members.length > 0) {
    await db.insert(notifications).values(
      members.map((m) => ({
        workspaceId: opts.workspaceId,
        userId: m.userId,
        type: "invoice_paid" as const,
        title: `Invoice ${row.number} paid`,
        body: "Payment received via Stripe.",
        link: `/invoices/${row.id}`,
      })),
    );
  }

  await fireTrigger("invoice_paid", {
    workspaceId: opts.workspaceId,
    triggeredObjectType: "invoice",
    triggeredObjectId: row.id,
    invoiceId: row.id,
    vars: { invoice_number: row.number },
  });
}

export async function POST(req: Request) {
  if (!env.STRIPE_SECRET_KEY || !env.STRIPE_WEBHOOK_SECRET) {
    return NextResponse.json(
      { error: "Stripe is not configured" },
      { status: 503 },
    );
  }

  const signature = req.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 400 });
  }

  const body = await req.text();
  const stripe = getStripe();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      env.STRIPE_WEBHOOK_SECRET,
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid signature";
    return NextResponse.json({ error: message }, { status: 400 });
  }

  try {
    switch (event.type) {
      // ----- Customer-invoice checkouts (your customers paying you) -----
      // and SaaS subscription checkouts (workspaces paying us). The two
      // share an event type — disambiguate via session.mode.
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session;

        if (session.mode === "subscription") {
          // SaaS billing: pull the freshly-created subscription so the
          // mirror in workspace_subscriptions is correct from the start.
          const workspaceId =
            session.metadata?.workspaceId ?? session.client_reference_id;
          const subscriptionId =
            typeof session.subscription === "string"
              ? session.subscription
              : session.subscription?.id ?? null;
          const customerId =
            typeof session.customer === "string"
              ? session.customer
              : session.customer?.id ?? null;

          if (workspaceId && subscriptionId && customerId) {
            const sub =
              await stripe.subscriptions.retrieve(subscriptionId);
            await syncSubscriptionToWorkspace({
              workspaceId,
              customerId,
              subscription: sub,
            });
          }
          break;
        }

        // Legacy: customer-invoice payment. The workspace is paying
        // *for one of their own customers*, not for the CRM itself.
        const invoiceId =
          session.metadata?.invoiceId ?? session.client_reference_id;
        const workspaceId = session.metadata?.workspaceId;
        const paymentIntentId =
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id ?? null;

        if (invoiceId && workspaceId) {
          if (
            event.type === "checkout.session.completed" &&
            session.payment_status !== "paid"
          ) {
            break;
          }
          await markInvoicePaid({
            invoiceId,
            workspaceId,
            paymentIntentId,
          });
        }
        break;
      }
      case "checkout.session.expired": {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.mode === "subscription") {
          // Nothing to mirror — the row is created on success only.
          break;
        }
        const invoiceId =
          session.metadata?.invoiceId ?? session.client_reference_id;
        const workspaceId = session.metadata?.workspaceId;
        if (invoiceId && workspaceId) {
          await db
            .update(invoices)
            .set({
              stripeCheckoutSessionId: null,
              stripePaymentLinkUrl: null,
            })
            .where(
              and(
                eq(invoices.id, invoiceId),
                eq(invoices.workspaceId, workspaceId),
                isNull(invoices.deletedAt),
              ),
            );
        }
        break;
      }

      // ----- SaaS subscription lifecycle -----
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = event.data.object as Stripe.Subscription;
        const workspaceId = await workspaceIdForSubscription(sub);
        const customerId =
          typeof sub.customer === "string" ? sub.customer : sub.customer.id;
        if (workspaceId) {
          await syncSubscriptionToWorkspace({
            workspaceId,
            customerId,
            subscription: sub,
          });
        }
        break;
      }

      // Stripe will keep retrying for ~3 weeks; we just mark the state so
      // the billing page can show a banner. The active/inactive logic in
      // queries.ts gives the workspace a grace period before features
      // start blocking.
      case "invoice.payment_failed": {
        const inv = event.data.object as Stripe.Invoice;
        // Stripe API 2026-04 moved `subscription` off Invoice and into
        // `parent.subscription_details.subscription`. Read defensively
        // so older accounts on legacy API versions still work.
        const legacy = (
          inv as unknown as { subscription?: string | { id?: string } }
        ).subscription;
        const modern = (
          inv as unknown as {
            parent?: { subscription_details?: { subscription?: string } };
          }
        ).parent?.subscription_details?.subscription;
        const subId =
          typeof legacy === "string"
            ? legacy
            : (legacy?.id ?? modern ?? null);
        if (subId) {
          const sub = await stripe.subscriptions.retrieve(subId);
          const workspaceId = await workspaceIdForSubscription(sub);
          const customerId =
            typeof sub.customer === "string" ? sub.customer : sub.customer.id;
          if (workspaceId) {
            await syncSubscriptionToWorkspace({
              workspaceId,
              customerId,
              subscription: sub,
            });
          }
        }
        break;
      }
      default:
        break;
    }
  } catch (err) {
    console.error("[stripe webhook] handler error", err);
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
