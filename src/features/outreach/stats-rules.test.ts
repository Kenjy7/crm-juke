import { describe, expect, it } from "vitest";
import {
  bounceWarning,
  formatRatio,
  periodStart,
  ratio,
  weekKey,
  weekKeysBetween,
} from "./stats-rules";

describe("ratio with the minimum-20 rule", () => {
  it("shows a percentage from 20 leads", () => {
    expect(formatRatio(ratio(16, 50))).toBe("32% (16/50)");
    expect(formatRatio(ratio(5, 20))).toBe("25% (5/20)");
  });
  it("shows only the count below 20", () => {
    expect(ratio(3, 12).pct).toBeNull();
    expect(formatRatio(ratio(3, 12))).toBe("3/12 · te weinig data");
    expect(formatRatio(ratio(0, 0))).toBe("0/0 · te weinig data");
  });
});

describe("bounceWarning", () => {
  it("warns above 3%", () => {
    expect(bounceWarning(4, 100)).toBe(true);
    expect(bounceWarning(3, 100)).toBe(false);
    expect(bounceWarning(0, 0)).toBe(false);
    expect(bounceWarning(1, 20)).toBe(true);
  });
});

describe("weekKey", () => {
  it("is the Monday of the Brussels week", () => {
    expect(weekKey(new Date("2026-10-02T10:00:00Z"))).toBe("2026-09-28"); // Friday
    expect(weekKey(new Date("2026-09-28T06:00:00Z"))).toBe("2026-09-28"); // Monday itself
    expect(weekKey(new Date("2026-10-04T21:00:00Z"))).toBe("2026-09-28"); // Sunday evening
  });
  it("uses the Brussels day, not UTC", () => {
    // Sunday 22:30 UTC is already Monday 00:30 in Brussels (CEST).
    expect(weekKey(new Date("2026-10-04T22:30:00Z"))).toBe("2026-10-05");
  });
});

describe("weekKeysBetween", () => {
  it("lists every week in the range", () => {
    expect(weekKeysBetween(new Date("2026-09-15T10:00:00Z"), new Date("2026-10-02T10:00:00Z"))).toEqual([
      "2026-09-14",
      "2026-09-21",
      "2026-09-28",
    ]);
  });
});

describe("periodStart", () => {
  const now = new Date("2026-10-02T10:00:00Z");
  it("counts back in days, or from New Year", () => {
    expect(periodStart("30", now)?.toISOString()).toBe("2026-09-02T10:00:00.000Z");
    expect(periodStart("year", now)?.toISOString()).toBe("2025-12-31T23:00:00.000Z");
    expect(periodStart("all", now)).toBeNull();
  });
});
