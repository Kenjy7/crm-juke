import { z } from "zod";

export const PROSPECT_SOURCES = ["google_places", "kbo"] as const;
export type ProspectSource = (typeof PROSPECT_SOURCES)[number];

export const PROSPECT_SOURCE_LABELS: Record<ProspectSource, string> = {
  google_places: "Google Maps",
  kbo: "KBO",
};

// A stored prospect can also come from manual research.
export type ProspectRowSource = ProspectSource | "research";

export const PROSPECT_ROW_SOURCE_LABELS: Record<ProspectRowSource, string> = {
  ...PROSPECT_SOURCE_LABELS,
  research: "Research",
};

export const PROSPECT_STATUSES = ["new", "added", "dismissed"] as const;
export type ProspectStatus = (typeof PROSPECT_STATUSES)[number];

// Why a prospect was dismissed. The reason tells the finder *what* was
// wrong, so it only learns from that part (a "wrong area" dismissal says
// nothing about the sector).
export const DISMISS_REASONS = [
  "has_website",
  "wrong_sector",
  "wrong_area",
  "too_big",
  "too_small",
  "no_contact",
  "closed",
  "known",
  "other",
  // Set by the finder itself (holdings, management companies), never
  // picked by hand, so it teaches the learner nothing.
  "auto_filtered",
] as const;
export type DismissReason = (typeof DISMISS_REASONS)[number];

export const DISMISS_REASON_LABELS: Record<DismissReason, string> = {
  has_website: "Already has a good website",
  wrong_sector: "Wrong sector",
  wrong_area: "Outside my area",
  too_big: "Too big / chain",
  too_small: "Too small / hobby",
  no_contact: "No way to reach them",
  closed: "Closed or inactive",
  known: "Already known / customer",
  other: "Other",
  auto_filtered: "Filtered out automatically",
};

export const googleSearchConfigSchema = z.object({
  // Free text, as you'd type it in Google Maps: "kapper Gent".
  query: z.string().trim().min(2, "Required").max(200),
  // Businesses without a website are the best web-design prospects.
  onlyWithoutWebsite: z.boolean().default(false),
});
export type GoogleSearchConfig = z.output<typeof googleSearchConfigSchema>;

const postCode = z.string().regex(/^\d{4}$/, "Postal codes are 4 digits");
const naceCode = z.string().regex(/^\d{2,7}$/, "NACE codes are 2–7 digits");

export const kboSearchConfigSchema = z.object({
  postCodes: z.array(postCode).min(1, "Add at least one postal code").max(30),
  // Prefixes: "96" matches every 96xxx activity. Empty = any activity.
  naceCodes: z.array(naceCode).max(30).default([]),
  // Only companies started within this many days. null = any age.
  foundedWithinDays: z.number().int().min(1).max(3650).nullable().default(null),
});
export type KboSearchConfig = z.output<typeof kboSearchConfigSchema>;

// Comma/space separated input from the dialog → list.
export const splitCodes = (s: string) =>
  s
    .split(/[\s,;]+/)
    .map((v) => v.trim())
    .filter(Boolean);

export const saveSearchSchema = z.discriminatedUnion("source", [
  z.object({
    id: z.uuid().optional(),
    name: z.string().trim().min(1, "Required").max(100),
    autoRun: z.boolean(),
    source: z.literal("google_places"),
    config: googleSearchConfigSchema,
  }),
  z.object({
    id: z.uuid().optional(),
    name: z.string().trim().min(1, "Required").max(100),
    autoRun: z.boolean(),
    source: z.literal("kbo"),
    config: kboSearchConfigSchema,
  }),
]);
export type SaveSearchValues = z.input<typeof saveSearchSchema>;

export const idSchema = z.object({ id: z.uuid() });
export const idsSchema = z.object({ ids: z.array(z.uuid()).min(1).max(200) });

export const dismissSchema = idsSchema.extend({
  reason: z.enum(DISMISS_REASONS).nullable().default(null),
  note: z.string().trim().max(500).nullable().default(null),
});
export type DismissValues = z.input<typeof dismissSchema>;
