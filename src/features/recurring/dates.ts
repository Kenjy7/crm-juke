import type { SubscriptionInterval } from "./schemas";

// Add `count` units of `interval` to a YYYY-MM-DD ISO date and return the
// next run date. We work in UTC to keep things deterministic — recurring
// jobs don't need timezone semantics, only date semantics.
export function addInterval(
  iso: string,
  interval: SubscriptionInterval,
  count: number,
): string {
  const [y, m, d] = iso.split("-").map((s) => Number.parseInt(s, 10));
  const date = new Date(Date.UTC(y, m - 1, d));

  if (interval === "weekly") {
    date.setUTCDate(date.getUTCDate() + 7 * count);
  } else if (interval === "monthly") {
    date.setUTCMonth(date.getUTCMonth() + count);
  } else if (interval === "quarterly") {
    date.setUTCMonth(date.getUTCMonth() + 3 * count);
  } else if (interval === "yearly") {
    date.setUTCFullYear(date.getUTCFullYear() + count);
  }

  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map((s) => Number.parseInt(s, 10));
  const date = new Date(Date.UTC(y, m - 1, d));
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}
