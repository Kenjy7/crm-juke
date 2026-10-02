// Outreach statistics (phase 7), the pure parts: the minimum-20 rule for
// ratios, week bucketing on the Brussels calendar and the bounce warning.
// No server-only import, so the tests can load it.

import { brusselsParts } from "./calendar";
import { brusselsDateString } from "./task-rules";

// Below this many leads a percentage says more about luck than about the
// mails: show the raw count instead.
export const MIN_GROUP_SIZE = 20;

// Above this share of bounces a sender domain starts getting flagged.
export const BOUNCE_WARNING_RATIO = 0.03;

export type Ratio = {
  numerator: number;
  denominator: number;
  /** Rounded percentage, or null when the group is too small to trust. */
  pct: number | null;
};

export function ratio(numerator: number, denominator: number): Ratio {
  return {
    numerator,
    denominator,
    pct: denominator >= MIN_GROUP_SIZE ? Math.round((numerator / denominator) * 100) : null,
  };
}

/** "32% (16/50)", or "3/12 · te weinig data" below the minimum. */
export function formatRatio(r: Ratio): string {
  if (r.pct === null) return `${r.numerator}/${r.denominator} · te weinig data`;
  return `${r.pct}% (${r.numerator}/${r.denominator})`;
}

export function bounceWarning(bounced: number, mailed: number): boolean {
  return mailed > 0 && bounced / mailed > BOUNCE_WARNING_RATIO;
}

/** The Monday of the Brussels week an instant falls in, as YYYY-MM-DD. */
export function weekKey(at: Date): string {
  const p = brusselsParts(at);
  const utcNoon = Date.UTC(p.year, p.month - 1, p.day, 12);
  const weekday = (new Date(utcNoon).getUTCDay() + 6) % 7; // Monday = 0
  return brusselsDateString(new Date(utcNoon - weekday * 24 * 60 * 60 * 1000 - 10 * 60 * 60 * 1000));
}

/** Every week key from `from` up to and including `to`'s week. */
export function weekKeysBetween(from: Date, to: Date): string[] {
  const keys: string[] = [];
  const last = weekKey(to);
  let cursor = new Date(from);
  for (let i = 0; i < 400; i++) {
    const key = weekKey(cursor);
    keys.push(key);
    if (key === last) break;
    cursor = new Date(cursor.getTime() + 7 * 24 * 60 * 60 * 1000);
  }
  return keys;
}

export const PERIODS = ["30", "90", "year", "all"] as const;
export type Period = (typeof PERIODS)[number];

export const PERIOD_LABELS: Record<Period, string> = {
  "30": "30 days",
  "90": "90 days",
  year: "This year",
  all: "All time",
};

/** Where a period starts; null means no lower bound. */
export function periodStart(period: Period, now = new Date()): Date | null {
  if (period === "all") return null;
  if (period === "year") {
    const p = brusselsParts(now);
    return new Date(`${p.year}-01-01T00:00:00+01:00`);
  }
  return new Date(now.getTime() - Number(period) * 24 * 60 * 60 * 1000);
}
