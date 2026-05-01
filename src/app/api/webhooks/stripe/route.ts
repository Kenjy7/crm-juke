import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { env } from "@/env";
import { db } from "@/lib/db";
import { invoices, notifications, workspaceMembers } from "@/lib/db/schema";
import { logActivity } from "@/lib/activity";
import { getStripe } from "@/lib/stripe";
import { fireTrigger } from "@/features/automations/engine";

// Stripe webhooks need the raw request body to verify signatures, and they
// run server-side only — never cache or prerender.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const invoiceId = session.metadata?.invoiceId ?? session.client_reference_id;
        const workspaceId = session.metadata?.workspaceId;
        const paymentIntentId =
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id ?? null;

        if (invoiceId && workspaceId && session.payment_status === "paid") {
          await markInvoicePaid({
            invoiceId,
            workspaceId,
            paymentIntentId,
          });
        }
        break;
      }
      case "checkout.session.async_payment_succeeded": {
        const session = event.data.object as Stripe.Checkout.Session;
        const invoiceId = session.metadata?.invoiceId ?? session.client_reference_id;
        const workspaceId = session.metadata?.workspaceId;
        const paymentIntentId =
          typeof session.payment_intent === "string"
            ? session.payment_intent
            : session.payment_intent?.id ?? null;

        if (invoiceId && workspaceId) {
          await markInvoicePaid({ invoiceId, workspaceId, paymentIntentId });
        }
        break;
      }
      case "checkout.session.expired": {
        const session = event.data.object as Stripe.Checkout.Session;
        const invoiceId = session.metadata?.invoiceId ?? session.client_reference_id;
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
      default:
        break;
    }
  } catch (err) {
    console.error("[stripe webhook] handler error", err);
    return NextResponse.json({ error: "Handler failed" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
