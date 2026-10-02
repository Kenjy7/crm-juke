import { describe, expect, it } from "vitest";
import {
  brusselsDateString,
  callTaskDueDate,
  needsOutcome,
  outcomeEffect,
  taskTypeAfterSecondMail,
} from "./task-rules";

describe("taskTypeAfterSecondMail", () => {
  it("calls when there's a number, otherwise LinkedIn", () => {
    expect(taskTypeAfterSecondMail(true)).toBe("call");
    expect(taskTypeAfterSecondMail(false)).toBe("linkedin");
  });
});

describe("callTaskDueDate", () => {
  it("lands 2 workdays after the send", () => {
    // Friday 2 Oct → Tuesday 6 Oct.
    expect(callTaskDueDate(new Date("2026-10-02T10:00:00Z"))).toBe("2026-10-06");
  });
  it("skips Belgian holidays", () => {
    // Tuesday 10 Nov → skips Wed 11 Nov (Wapenstilstand) → Friday 13 Nov.
    expect(callTaskDueDate(new Date("2026-11-10T10:00:00Z"))).toBe("2026-11-13");
  });
});

describe("brusselsDateString", () => {
  it("uses the Brussels calendar day, not UTC", () => {
    // 23:30 UTC on the 2nd is already the 3rd in Brussels (CEST).
    expect(brusselsDateString(new Date("2026-10-02T23:30:00Z"))).toBe("2026-10-03");
  });
});

describe("outcomeEffect", () => {
  it("interest answers the sequence, a no stops it", () => {
    expect(outcomeEffect("interested")).toBe("answered");
    expect(outcomeEffect("not_interested")).toBe("stopped");
  });
  it("the other outcomes only log", () => {
    expect(outcomeEffect("reached")).toBeNull();
    expect(outcomeEffect("not_reached")).toBeNull();
    expect(outcomeEffect("voicemail")).toBeNull();
  });
});

describe("needsOutcome", () => {
  it("asks how it went for call and LinkedIn only", () => {
    expect(needsOutcome("call")).toBe(true);
    expect(needsOutcome("linkedin")).toBe(true);
    expect(needsOutcome("recontact")).toBe(false);
    expect(needsOutcome("review")).toBe(false);
  });
});

describe("quote follow-up", () => {
  it("recognises a quote stage in Dutch and English", async () => {
    const { isQuoteStage } = await import("./task-rules");
    expect(isQuoteStage("Offerte verstuurd")).toBe(true);
    expect(isQuoteStage("Proposal sent")).toBe(true);
    expect(isQuoteStage("In gesprek")).toBe(false);
  });
  it("chases the quote 5 workdays later", async () => {
    const { quoteFollowUpDueDate } = await import("./task-rules");
    // Friday 2 Oct + 5 workdays = Friday 9 Oct.
    expect(quoteFollowUpDueDate(new Date("2026-10-02T10:00:00Z"))).toBe("2026-10-09");
  });
});
