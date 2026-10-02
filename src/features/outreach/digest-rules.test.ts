import { describe, expect, it } from "vitest";
import { digestIsEmpty, renderDigest, shouldSendDigest, type DigestData } from "./digest-rules";

const empty: DigestData = {
  toApprove: 0,
  toReview: 0,
  unmatched: 0,
  tasksDue: [],
  sentYesterday: 0,
  answersYesterday: [],
  bookingsYesterday: [],
  queued: 0,
  sendsLeftToday: 10,
  bounceWarning: false,
};

describe("shouldSendDigest", () => {
  it("sends in the 8 o'clock hour Brussels time on a workday", () => {
    expect(shouldSendDigest(new Date("2026-10-02T06:00:00Z"), null)).toBe(true); // Fri 8:00 CEST
    expect(shouldSendDigest(new Date("2026-10-02T07:00:00Z"), null)).toBe(false); // 9:00
    expect(shouldSendDigest(new Date("2026-12-04T07:10:00Z"), null)).toBe(true); // Fri 8:10 CET
    expect(shouldSendDigest(new Date("2026-12-04T06:10:00Z"), null)).toBe(false); // 7:10 CET
  });
  it("skips weekends and holidays", () => {
    expect(shouldSendDigest(new Date("2026-10-03T06:30:00Z"), null)).toBe(false); // Saturday
    expect(shouldSendDigest(new Date("2026-11-11T07:30:00Z"), null)).toBe(false); // Wapenstilstand
  });
  it("sends once per day, whatever the cron does", () => {
    const now = new Date("2026-12-04T07:10:00Z"); // 8:10 CET
    expect(shouldSendDigest(now, new Date("2026-12-03T07:05:00Z"))).toBe(true); // yesterday's
    expect(shouldSendDigest(now, new Date("2026-12-04T05:05:00Z"))).toBe(false); // today 6:05 Brussels? 6:05Z=7:05 CET — same day
  });
});

describe("renderDigest", () => {
  const url = "https://crm.example";
  it("sends nothing when there is nothing to tell", () => {
    expect(digestIsEmpty(empty)).toBe(true);
    expect(renderDigest(empty, url)).toBeNull();
  });
  it("names what needs you, with links", () => {
    const out = renderDigest(
      {
        ...empty,
        toApprove: 2,
        toReview: 1,
        tasksDue: ["Call · Bakkerij Jan (overdue)"],
        sentYesterday: 3,
        answersYesterday: ["Bakkerij Jan: interesse"],
        bookingsYesterday: ["Jan Peeters · vr 9 okt 11:00"],
        queued: 1,
        sendsLeftToday: 7,
        bounceWarning: true,
      },
      url,
      new Date("2026-10-02T06:05:00Z"),
    );
    expect(out?.subject).toContain("2 concepten");
    expect(out?.subject).toContain("1 antwoord");
    expect(out?.subject).toContain("1 taak");
    expect(out?.text).toContain("2 concepten wachten op je goedkeuring");
    expect(out?.text).toContain(`${url}/leads/outreach/unmatched`.replace("/unmatched", "")); // base link present
    expect(out?.text).toContain("Call · Bakkerij Jan (overdue)");
    expect(out?.text).toContain("3 mails verstuurd");
    expect(out?.text).toContain("Antwoord van Bakkerij Jan: interesse");
    expect(out?.text).toContain("Gesprek geboekt: Jan Peeters");
    expect(out?.text).toContain("Meer dan 3% bounces");
  });
  it("keeps a quiet day quiet: only the queue when the limit is hit", () => {
    const out = renderDigest({ ...empty, sendsLeftToday: 0, queued: 2 }, url);
    expect(out?.text).toContain("2 mails staan klaar");
    expect(out?.text).toContain("geen ruimte meer onder de daglimiet");
    expect(out?.text).not.toContain("TE DOEN");
  });
});
