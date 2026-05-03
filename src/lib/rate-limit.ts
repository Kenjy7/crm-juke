import "server-only";
import { lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { rateLimits } from "@/lib/db/schema";

export type RateLimitInput = {
  /**
   * Unique bucket key. Convention: `<feature>:<scope>:<id>` — e.g.
   * `ai:draft:userid` so each user has their own counter and one feature
   * can't drain another's budget.
   */
  key: string;
  /** Maximum allowed hits per window. */
  limit: number;
  /** Window length. Counters bucket on the boundary, not a sliding window. */
  windowMinutes: number;
};

export type RateLimitResult =
  | { ok: true; remaining: number }
  | { ok: false; retryAfterSeconds: number };

/**
 * Atomic counter-bump via INSERT ... ON CONFLICT. One round trip, no
 * read-then-write race. Bypasses RLS by using the service-role `db` —
 * the table itself has RLS locked down so user sessions can't poke at
 * the counters directly.
 *
 * Counters bucket per fixed window (e.g. floor of the minute / hour).
 * Cheap and "good enough" — the only edge case is a user could exceed
 * their hourly budget by up to 2x if requests cluster across the bucket
 * boundary. For abuse prevention that's fine.
 */
export async function checkRateLimit(
  input: RateLimitInput,
): Promise<RateLimitResult> {
  const windowMs = input.windowMinutes * 60_000;
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / windowMs) * windowMs);
  const nextWindow = new Date(windowStart.getTime() + windowMs);

  const result = await db
    .insert(rateLimits)
    .values({ key: input.key, windowStart, count: 1 })
    .onConflictDoUpdate({
      target: [rateLimits.key, rateLimits.windowStart],
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });

  const count = result[0]?.count ?? 1;

  if (count > input.limit) {
    return {
      ok: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((nextWindow.getTime() - now) / 1000),
      ),
    };
  }

  return { ok: true, remaining: input.limit - count };
}

/**
 * Sweep stale rate-limit rows. Cheap insert, but rows accumulate; run
 * weekly via cron to keep the table small. Idempotent.
 */
export async function purgeOldRateLimits() {
  const cutoff = new Date(Date.now() - 24 * 60 * 60_000); // 24h
  await db
    .delete(rateLimits)
    .where(lt(rateLimits.windowStart, cutoff));
}
