import "server-only";
import crypto from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { webhookDeliveries, webhookEndpoints } from "@/lib/db/schema";
import { safeFetch, UnsafeUrlError } from "@/lib/ssrf";

// Sign payloads with HMAC-SHA256 of (timestamp + "." + body), set in
// X-CRM-Signature: t=<unix>,v1=<hex>. Receivers can verify by recomputing.
function sign(body: string, secret: string): { ts: string; sig: string } {
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = crypto
    .createHmac("sha256", secret)
    .update(`${ts}.${body}`)
    .digest("hex");
  return { ts, sig };
}

// Best-effort fan-out. Failures are recorded in webhook_deliveries but
// never propagate — webhook delivery is fire-and-forget from the caller's
// perspective. Endpoints with too many consecutive failures get auto-disabled.
const MAX_CONSECUTIVE_FAILURES = 10;
const TIMEOUT_MS = 8000;

export async function dispatchWebhook(
  workspaceId: string,
  event: string,
  payload: Record<string, unknown>,
): Promise<void> {
  let endpoints;
  try {
    endpoints = await db
      .select()
      .from(webhookEndpoints)
      .where(
        and(
          eq(webhookEndpoints.workspaceId, workspaceId),
          eq(webhookEndpoints.enabled, true),
          sql`${event} = ANY(${webhookEndpoints.events})`,
        ),
      );
  } catch (e) {
    console.error("[webhooks] failed to load endpoints", e);
    return;
  }

  if (endpoints.length === 0) return;

  const body = JSON.stringify({
    event,
    workspaceId,
    timestamp: new Date().toISOString(),
    data: payload,
  });

  await Promise.allSettled(
    endpoints.map(async (ep) => {
      const { ts, sig } = sign(body, ep.secret);
      const start = Date.now();
      let statusCode: number | null = null;
      let errorMsg: string | null = null;

      try {
        const res = await safeFetch(
          ep.url,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-CRM-Event": event,
              "X-CRM-Signature": `t=${ts},v1=${sig}`,
              "User-Agent": "crm-juke-webhooks/1.0",
            },
            body,
          },
          { httpsOnly: true, maxRedirects: 0, maxBytes: 64 * 1024, timeoutMs: TIMEOUT_MS },
        );
        statusCode = res.status;
        if (!res.ok) {
          errorMsg = `HTTP ${res.status}`;
        }
      } catch (e) {
        // Generic message: raw network errors would turn delivery logs into
        // an internal port scanner.
        errorMsg =
          e instanceof UnsafeUrlError
            ? e.message
            : e instanceof Error && e.name === "AbortError"
              ? "Timed out"
              : "Delivery failed";
      }

      const ok = statusCode !== null && statusCode >= 200 && statusCode < 300;

      await db
        .insert(webhookDeliveries)
        .values({
          workspaceId,
          endpointId: ep.id,
          event,
          statusCode,
          durationMs: Date.now() - start,
          error: errorMsg?.slice(0, 500) ?? null,
        })
        .catch(() => {});

      const nextFailures = ok ? 0 : (ep.consecutiveFailures ?? 0) + 1;
      const shouldDisable = nextFailures >= MAX_CONSECUTIVE_FAILURES;

      await db
        .update(webhookEndpoints)
        .set({
          lastDeliveryAt: new Date(),
          lastStatusCode: statusCode,
          consecutiveFailures: nextFailures,
          ...(shouldDisable ? { enabled: false } : {}),
        })
        .where(eq(webhookEndpoints.id, ep.id))
        .catch(() => {});
    }),
  );
}
