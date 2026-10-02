import { describe, expect, it } from "vitest";
import {
  addWorkdays,
  belgianHolidays,
  brusselsParts,
  easterSunday,
  isSendTime,
  isWorkday,
  nextSendTime,
  startOfBrusselsDay,
} from "./calendar";

// Brussels is UTC+2 in summer time, UTC+1 in winter time.
const at = (iso: string) => new Date(iso);

describe("Belgian holidays", () => {
  it("computes Easter", () => {
    expect(easterSunday(2026)).toEqual({ year: 2026, month: 4, day: 5 });
    expect(easterSunday(2027)).toEqual({ year: 2027, month: 3, day: 28 });
  });
  it("has the ten legal holidays of 2026", () => {
    expect([...belgianHolidays(2026)].sort()).toEqual(
      ["1-1", "4-6", "5-1", "5-14", "5-25", "7-21", "8-15", "11-1", "11-11", "12-25"].sort(),
    );
  });
  it("treats weekends and holidays as non-workdays", () => {
    expect(isWorkday({ year: 2026, month: 10, day: 2 })).toBe(true); // Friday
    expect(isWorkday({ year: 2026, month: 10, day: 3 })).toBe(false); // Saturday
    expect(isWorkday({ year: 2026, month: 11, day: 11 })).toBe(false); // Wednesday, Wapenstilstand
    expect(isWorkday({ year: 2026, month: 4, day: 6 })).toBe(false); // Paasmaandag
  });
});

describe("send window", () => {
  it("opens at 8:30 and closes at 17:00 Brussels time", () => {
    expect(isSendTime(at("2026-10-02T06:29:00Z"))).toBe(false); // 8:29
    expect(isSendTime(at("2026-10-02T06:30:00Z"))).toBe(true); // 8:30
    expect(isSendTime(at("2026-10-02T14:59:00Z"))).toBe(true); // 16:59
    expect(isSendTime(at("2026-10-02T15:00:00Z"))).toBe(false); // 17:00
  });
  it("uses winter time after the DST switch", () => {
    expect(isSendTime(at("2026-11-03T07:29:00Z"))).toBe(false); // 8:29 CET
    expect(isSendTime(at("2026-11-03T07:30:00Z"))).toBe(true); // 8:30 CET
  });
  it("is closed on weekends and holidays", () => {
    expect(isSendTime(at("2026-10-03T10:00:00Z"))).toBe(false); // Saturday
    expect(isSendTime(at("2026-11-11T10:00:00Z"))).toBe(false); // Wapenstilstand
  });
  it("finds the next opening", () => {
    const inside = at("2026-10-02T10:00:00Z");
    expect(nextSendTime(inside)).toBe(inside);
    // Friday evening → Monday 8:30.
    expect(nextSendTime(at("2026-10-02T18:00:00Z")).toISOString()).toBe("2026-10-05T06:30:00.000Z");
    // Early morning on a workday → same day 8:30.
    expect(nextSendTime(at("2026-10-05T04:00:00Z")).toISOString()).toBe("2026-10-05T06:30:00.000Z");
    // Tuesday evening before Wapenstilstand → Thursday 8:30 CET.
    expect(nextSendTime(at("2026-11-10T18:00:00Z")).toISOString()).toBe("2026-11-12T07:30:00.000Z");
  });
});

describe("addWorkdays", () => {
  it("skips weekends", () => {
    // Friday + 5 workdays = next Friday, same time.
    expect(addWorkdays(at("2026-10-02T08:00:00Z"), 5).toISOString()).toBe("2026-10-09T08:00:00.000Z");
  });
  it("skips holidays", () => {
    // Monday 9 Nov + 5 workdays, skipping Wed 11 Nov = Tue 17 Nov.
    expect(addWorkdays(at("2026-11-09T09:00:00Z"), 5).toISOString()).toBe("2026-11-17T09:00:00.000Z");
  });
  it("keeps the Brussels time of day across the DST switch", () => {
    // Fri 23 Oct 10:00 CEST + 5 workdays = Fri 30 Oct... DST ends 25 Oct, so 10:00 CET.
    const out = addWorkdays(at("2026-10-23T08:00:00Z"), 5);
    expect(out.toISOString()).toBe("2026-10-30T09:00:00.000Z");
    expect(brusselsParts(out).hour).toBe(10);
  });
});

describe("startOfBrusselsDay", () => {
  it("is midnight Brussels time, not UTC", () => {
    expect(startOfBrusselsDay(at("2026-10-02T10:00:00Z")).toISOString()).toBe("2026-10-01T22:00:00.000Z");
    // 00:30 Brussels is still the previous day in UTC.
    expect(startOfBrusselsDay(at("2026-10-01T22:30:00Z")).toISOString()).toBe("2026-10-01T22:00:00.000Z");
  });
});
