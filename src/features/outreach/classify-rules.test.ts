import { describe, expect, it } from "vitest";
import {
  effectiveCategory,
  parseClassification,
  recontactDate,
  resumeDate,
  UNCLEAR,
} from "./classify-rules";

const base = {
  categorie: "interesse",
  zekerheid: 0.9,
  samenvatting: "Wil een gesprek",
  terugkeerdatum: null,
  opnieuw_contacteren_op: null,
  nieuwe_contactpersoon: null,
  voorgesteld_antwoord: "Beste, graag!",
};

describe("parseClassification", () => {
  it("accepts the schema from the spec", () => {
    const c = parseClassification(JSON.stringify(base));
    expect(c?.categorie).toBe("interesse");
    expect(c?.voorgesteld_antwoord).toBe("Beste, graag!");
  });
  it("accepts a code fence around the JSON", () => {
    expect(parseClassification("```json\n" + JSON.stringify(base) + "\n```")?.categorie).toBe("interesse");
  });
  it("is null on invalid JSON or an unknown category", () => {
    expect(parseClassification("niet json")).toBeNull();
    expect(parseClassification(JSON.stringify({ ...base, categorie: "spam" }))).toBeNull();
  });
  it("is forgiving about the optional fields", () => {
    const c = parseClassification(JSON.stringify({ categorie: "afwezig", zekerheid: "0.8", terugkeerdatum: "zomaar" }));
    expect(c?.categorie).toBe("afwezig");
    expect(c?.zekerheid).toBe(0.8);
    expect(c?.terugkeerdatum).toBeNull();
  });
});

describe("effectiveCategory", () => {
  it("keeps a confident pick", () => {
    expect(effectiveCategory({ ...UNCLEAR, categorie: "interesse", zekerheid: 0.7 })).toBe("interesse");
  });
  it("turns a doubtful pick into onduidelijk", () => {
    expect(effectiveCategory({ ...UNCLEAR, categorie: "interesse", zekerheid: 0.69 })).toBe("onduidelijk");
  });
});

const now = new Date("2026-10-02T10:00:00Z");

describe("recontactDate", () => {
  it("uses the named date", () => {
    expect(recontactDate({ ...UNCLEAR, opnieuw_contacteren_op: "2027-01-15" }, now).toISOString()).toBe(
      "2027-01-15T11:00:00.000Z",
    );
  });
  it("falls back to the return date, then to 3 months", () => {
    // 1 Nov 2026 is a Sunday and a holiday: the task lands on Monday 2 Nov.
    expect(recontactDate({ ...UNCLEAR, terugkeerdatum: "2026-11-01" }, now).getUTCDate()).toBe(2);
    // 2 Jan 2027 is a Saturday: Monday 4 Jan.
    expect(recontactDate(UNCLEAR, now).toISOString()).toBe("2027-01-04T10:00:00.000Z");
  });
  it("never lands in the past or on a holiday", () => {
    expect(recontactDate({ ...UNCLEAR, opnieuw_contacteren_op: "2026-01-01" }, now).toISOString()).toBe(
      "2027-01-04T10:00:00.000Z",
    );
    // New Year's Day 2027 (a Friday) shifts to Monday 4 Jan.
    expect(recontactDate({ ...UNCLEAR, opnieuw_contacteren_op: "2027-01-01" }, now).toISOString()).toBe(
      "2027-01-04T11:00:00.000Z",
    );
  });
});

describe("resumeDate", () => {
  it("is one workday after the return date", () => {
    // Friday 9 Oct back → Monday 12 Oct, same Brussels time of day.
    expect(resumeDate({ ...UNCLEAR, terugkeerdatum: "2026-10-09" }, now).toISOString()).toBe(
      "2026-10-12T11:00:00.000Z",
    );
  });
  it("is 7 days without a usable date", () => {
    expect(resumeDate(UNCLEAR, now).toISOString()).toBe("2026-10-09T10:00:00.000Z");
    expect(resumeDate({ ...UNCLEAR, terugkeerdatum: "2026-01-01" }, now).toISOString()).toBe(
      "2026-10-09T10:00:00.000Z",
    );
  });
});
