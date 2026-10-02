// The Calendly webhook, the pure parts: checking the signature and reading
// the booking out of the payload. No server-only import, so the tests can
// load it.

import { createHmac, timingSafeEqual } from "node:crypto";

// How old a webhook may be before we refuse it (replay protection).
export const SIGNATURE_TOLERANCE_MS = 5 * 60_000;

/**
 * Calendly signs `${t}.${body}` with HMAC-SHA256 and sends
 * `Calendly-Webhook-Signature: t=<unix seconds>,v1=<hex>`.
 */
export function verifyCalendlySignature(
  header: string | null,
  rawBody: string,
  signingKey: string,
  now = new Date(),
): boolean {
  if (!header) return false;
  const parts = new Map(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i).trim(), p.slice(i + 1).trim()] as const;
    }),
  );
  const t = parts.get("t");
  const v1 = parts.get("v1");
  if (!t || !v1 || !/^\d+$/.test(t)) return false;
  if (Math.abs(now.getTime() - Number(t) * 1000) > SIGNATURE_TOLERANCE_MS) return false;

  const expected = createHmac("sha256", signingKey).update(`${t}.${rawBody}`).digest();
  let given: Buffer;
  try {
    given = Buffer.from(v1, "hex");
  } catch {
    return false;
  }
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export type Booking = {
  kind: "created" | "canceled";
  email: string;
  name: string | null;
  /** When the meeting starts; null when the payload didn't carry it. */
  startTime: Date | null;
  eventName: string | null;
};

/** The booking inside an invitee.created / invitee.canceled payload. */
export function parseBooking(json: unknown): Booking | null {
  const root = json as {
    event?: string;
    payload?: {
      email?: string;
      name?: string;
      scheduled_event?: { start_time?: string; name?: string };
    };
  };
  const kind =
    root?.event === "invitee.created" ? "created" : root?.event === "invitee.canceled" ? "canceled" : null;
  const email = root?.payload?.email?.trim().toLowerCase();
  if (!kind || !email || !email.includes("@")) return null;
  const start = root.payload?.scheduled_event?.start_time;
  const startTime = start ? new Date(start) : null;
  return {
    kind,
    email,
    name: root.payload?.name?.trim() || null,
    startTime: startTime && !Number.isNaN(startTime.getTime()) ? startTime : null,
    eventName: root.payload?.scheduled_event?.name?.trim() || null,
  };
}
