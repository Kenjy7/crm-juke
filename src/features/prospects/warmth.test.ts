import { describe, expect, it } from "vitest";
import type { Enrichment, Signals } from "@/features/outreach/schemas";
import { computeWarmth } from "./warmth";

const signals: Signals = {
  hasWebsite: null,
  onlineBooking: null,
  phoneOnly: null,
  contactForm: null,
  pdfForms: null,
  webshop: null,
  mobileFriendly: null,
  chatbot: null,
  adminVacancy: null,
  digitalVacancy: null,
  reachabilityComplaints: null,
};

const enrichment: Enrichment = {
  website: null,
  kbo: null,
  google: null,
  jobs: [],
  reviewSnippets: [],
  signals,
  notes: [],
};

const warmth = (recipientEmail: string | null) =>
  computeWarmth({
    prospect: { category: null, email: null, phone: null, foundedOn: null },
    enrichment,
    recipientEmail,
    fit: null,
  });

describe("computeWarmth reach", () => {
  it("scores a shared inbox above a personal address", () => {
    expect(warmth("info@bakkerij.be").score).toBeGreaterThan(warmth("jan@bakkerij.be").score);
  });

  it("gives a personal address only a little, since mailing it needs consent", () => {
    expect(warmth("jan@bakkerij.be").score - warmth(null).score).toBeLessThanOrEqual(5);
    expect(warmth("jan@bakkerij.be").reasons.map((r) => r.text)).toContain(
      "Only a personal address: mailing it needs consent",
    );
  });
});
