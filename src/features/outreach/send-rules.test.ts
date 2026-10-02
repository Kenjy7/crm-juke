import { describe, expect, it } from "vitest";
import {
  decideSend,
  isExcluded,
  sendPauseMs,
  withUnsubscribeLink,
  type SendFacts,
} from "./send-rules";

const ok: SendFacts = {
  kind: "sequence",
  optedOut: false,
  bounced: false,
  isCustomer: false,
  excluded: false,
  sequenceStatus: "active",
  repliedSinceLastMail: false,
  sentToday: 3,
  dailyLimit: 10,
  inOtherSequence: false,
};

describe("decideSend", () => {
  it("sends when every check passes", () => {
    expect(decideSend(ok)).toEqual({ action: "send" });
  });

  describe("check 1: opted out, bounced or customer", () => {
    it("blocks a lead that opted out", () => {
      expect(decideSend({ ...ok, optedOut: true })).toEqual({ action: "block", check: "opted_out" });
    });
    it("blocks an address that bounced", () => {
      expect(decideSend({ ...ok, bounced: true })).toEqual({ action: "block", check: "bounced" });
    });
    it("blocks an existing customer", () => {
      expect(decideSend({ ...ok, isCustomer: true })).toEqual({ action: "block", check: "customer" });
    });
  });

  describe("check 2: exclusion list", () => {
    it("blocks an excluded address", () => {
      expect(decideSend({ ...ok, excluded: true })).toEqual({ action: "block", check: "excluded" });
    });
  });

  describe("check 3: sequence status", () => {
    it.each(["answered", "completed", "stopped", "paused", "not_started"])("blocks when the sequence is %s", (s) => {
      expect(decideSend({ ...ok, sequenceStatus: s })).toEqual({ action: "block", check: "sequence_not_active" });
    });
  });

  describe("check 4: reply since the previous mail", () => {
    it("blocks when they wrote back", () => {
      expect(decideSend({ ...ok, repliedSinceLastMail: true })).toEqual({ action: "block", check: "replied" });
    });
  });

  describe("check 5: daily limit", () => {
    it("waits once the limit is reached", () => {
      expect(decideSend({ ...ok, sentToday: 10 })).toEqual({ action: "wait", check: "daily_limit" });
    });
    it("waits over the limit", () => {
      expect(decideSend({ ...ok, sentToday: 12, dailyLimit: 10 })).toEqual({ action: "wait", check: "daily_limit" });
    });
    it("sends the last one under the limit", () => {
      expect(decideSend({ ...ok, sentToday: 9 })).toEqual({ action: "send" });
    });
    it("respects a custom limit", () => {
      expect(decideSend({ ...ok, sentToday: 4, dailyLimit: 5 })).toEqual({ action: "send" });
      expect(decideSend({ ...ok, sentToday: 5, dailyLimit: 5 })).toEqual({ action: "wait", check: "daily_limit" });
    });
  });

  describe("check 6: another active sequence", () => {
    it("blocks an address that is in another sequence", () => {
      expect(decideSend({ ...ok, inOtherSequence: true })).toEqual({ action: "block", check: "other_sequence" });
    });
  });

  it("a permanent block wins over the daily limit", () => {
    expect(decideSend({ ...ok, optedOut: true, sentToday: 99 })).toEqual({ action: "block", check: "opted_out" });
  });
});

describe("decideSend for a reply to someone who wrote back", () => {
  const reply: SendFacts = { ...ok, kind: "reply", sequenceStatus: "answered" };
  it("sends despite the sequence being answered, the daily limit and other sequences", () => {
    expect(decideSend({ ...reply, sentToday: 99, inOtherSequence: true, isCustomer: true })).toEqual({
      action: "send",
    });
  });
  it("still respects opt-out, bounce and the exclusion list", () => {
    expect(decideSend({ ...reply, optedOut: true })).toEqual({ action: "block", check: "opted_out" });
    expect(decideSend({ ...reply, bounced: true })).toEqual({ action: "block", check: "bounced" });
    expect(decideSend({ ...reply, excluded: true })).toEqual({ action: "block", check: "excluded" });
  });
});

describe("isExcluded", () => {
  const list = ["jan@bakkerij.be", "concurrent.be", "@spam.com"];
  it("matches a full address, case-insensitive", () => {
    expect(isExcluded("Jan@Bakkerij.be", list)).toBe(true);
    expect(isExcluded("info@bakkerij.be", list)).toBe(false);
  });
  it("matches a domain and its subdomains", () => {
    expect(isExcluded("info@concurrent.be", list)).toBe(true);
    expect(isExcluded("info@mail.concurrent.be", list)).toBe(true);
    expect(isExcluded("info@nietconcurrent.be", list)).toBe(false);
  });
  it("accepts a domain written with @", () => {
    expect(isExcluded("x@spam.com", list)).toBe(true);
  });
});

describe("sendPauseMs", () => {
  it("stays between 2 and 8 minutes", () => {
    expect(sendPauseMs(() => 0)).toBe(2 * 60_000);
    expect(sendPauseMs(() => 1)).toBe(8 * 60_000);
    expect(sendPauseMs(() => 0.5)).toBe(5 * 60_000);
  });
});

describe("withUnsubscribeLink", () => {
  const line = "Liever geen mails meer van mij? Laat het gerust weten.";
  const sig = "Met vriendelijke groeten,";
  const url = "https://crm.example/u/abc";

  it("adds the link under the opt-out line", () => {
    const body = `Beste Jan,\n\nTekst.\n\n${line}\n\n${sig}\n\nKenjy`;
    expect(withUnsubscribeLink(body, url, line, sig)).toBe(
      `Beste Jan,\n\nTekst.\n\n${line}\nAfmelden: ${url}\n\n${sig}\n\nKenjy`,
    );
  });
  it("puts the line above the signature when it was removed", () => {
    const body = `Beste Jan,\n\nTekst.\n\n${sig}\n\nKenjy`;
    expect(withUnsubscribeLink(body, url, line, sig)).toBe(
      `Beste Jan,\n\nTekst.\n\n${line}\nAfmelden: ${url}\n\n${sig}\n\nKenjy`,
    );
  });
  it("appends it when there is no signature either", () => {
    expect(withUnsubscribeLink("Tekst.", url, line, sig)).toBe(`Tekst.\n\n${line}\nAfmelden: ${url}`);
  });
});
