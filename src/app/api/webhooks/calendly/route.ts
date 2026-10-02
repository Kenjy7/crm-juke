import { NextResponse } from "next/server";
import { env } from "@/env";
import { recordBooking } from "@/features/outreach/booking";
import { parseBooking, verifyCalendlySignature } from "@/features/outreach/calendly-rules";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Calendly webhook (invitee.created / invitee.canceled). Point a webhook
// subscription at /api/webhooks/calendly and put its signing key in
// CALENDLY_WEBHOOK_SECRET.
export async function POST(req: Request) {
  if (!env.CALENDLY_WEBHOOK_SECRET) {
    return NextResponse.json({ error: "CALENDLY_WEBHOOK_SECRET is not set" }, { status: 503 });
  }
  const raw = await req.text();
  if (!verifyCalendlySignature(req.headers.get("calendly-webhook-signature"), raw, env.CALENDLY_WEBHOOK_SECRET)) {
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const booking = parseBooking(json);
  // Events we don't act on are acknowledged, so Calendly stops retrying.
  if (!booking) return NextResponse.json({ ok: true, ignored: true });

  const result = await recordBooking(booking);
  return NextResponse.json({ ok: true, ...result });
}
