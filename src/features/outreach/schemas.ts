import { z } from "zod";
import { PROVINCES } from "./send-rules";

export const OUTREACH_STATUSES = [
  "enriched",
  "draft_ready",
  "queued",
  "sent",
  "replied",
  "skipped",
  "no_reply",
  "opted_out",
  "blocked",
] as const;
export type OutreachStatus = (typeof OUTREACH_STATUSES)[number];

/** A sequence is the first mail plus two follow-ups. */
export const MAILS_PER_SEQUENCE = 3;

export type SequenceStatus = "not_started" | "active" | "paused" | "answered" | "completed" | "stopped";

export const SEQUENCE_STATUS_LABELS: Record<SequenceStatus, string> = {
  not_started: "Not started",
  active: "Active",
  paused: "Paused",
  answered: "Answered",
  completed: "Completed",
  stopped: "Stopped",
};

export type NextActionType = "follow_up" | "recontact" | "call" | "linkedin" | "review" | "meeting";

export const NEXT_ACTION_LABELS: Record<NextActionType, string> = {
  follow_up: "follow-up",
  recontact: "contact again",
  call: "call",
  linkedin: "LinkedIn",
  review: "review",
  meeting: "meeting",
};

export const OUTREACH_STATUS_LABELS: Record<OutreachStatus, string> = {
  enriched: "Researched",
  draft_ready: "Draft ready",
  queued: "Approved, in the send queue",
  sent: "Sent",
  replied: "Replied",
  skipped: "Not a fit",
  no_reply: "No reply",
  opted_out: "Opted out",
  blocked: "Stopped by a send check",
};

// Below this score the AI advises not to mail. You can still write one.
export const MIN_SCORE_TO_MAIL = 3;

export const SECTORS = [
  "horeca",
  "vrije_beroepen",
  "bouw_installatie",
  "retail",
  "zorg_welzijn",
  "persoonlijke_diensten",
  "andere",
] as const;
export type Sector = (typeof SECTORS)[number];

export const SECTOR_LABELS: Record<Sector, string> = {
  horeca: "Hospitality",
  vrije_beroepen: "Offices & practices",
  bouw_installatie: "Construction & installation",
  retail: "Retail",
  zorg_welzijn: "Care & wellbeing",
  persoonlijke_diensten: "Personal services",
  andere: "Other",
};

// --- What enrichment finds -------------------------------------------------

// true / false when we could check it, null when we couldn't (e.g. the
// website didn't load), so the AI never reads "unknown" as "no".
export type Signals = {
  hasWebsite: boolean | null;
  onlineBooking: boolean | null;
  phoneOnly: boolean | null;
  contactForm: boolean | null;
  pdfForms: boolean | null;
  webshop: boolean | null;
  mobileFriendly: boolean | null;
  chatbot: boolean | null;
  adminVacancy: boolean | null;
  digitalVacancy: boolean | null;
  reachabilityComplaints: boolean | null;
};

export const SIGNAL_LABELS: Record<keyof Signals, string> = {
  hasWebsite: "Has a website",
  onlineBooking: "Online booking",
  phoneOnly: "Only reachable by phone",
  contactForm: "Contact form",
  pdfForms: "PDF forms to fill in",
  webshop: "Webshop",
  mobileFriendly: "Mobile friendly",
  chatbot: "Chat widget",
  adminVacancy: "Hiring admin / planning / reception",
  digitalVacancy: "Hiring for AI / digital",
  reachabilityComplaints: "Reviews complain about reachability",
};

// Signals where "yes" points at work Juke could take over.
export const PAIN_SIGNALS: (keyof Signals)[] = [
  "phoneOnly",
  "pdfForms",
  "adminVacancy",
  "digitalVacancy",
  "reachabilityComplaints",
];

export type WebsiteInfo = {
  url: string;
  ok: boolean;
  status: number | null;
  error: string | null;
  title: string | null;
  description: string | null;
  pagesRead: string[];
  text: string;
  emails: string[];
  phones: string[];
  socials: Record<string, string>;
  tools: string[];
  copyrightYear: number | null;
};

export type KboInfo = {
  number: string;
  name: string | null;
  legalForm: string | null;
  startDate: string | null;
  status: string | null;
  nace: { code: string; description: string }[];
  website: string | null;
  email: string | null;
  phone: string | null;
};

export type GoogleInfo = {
  placeId: string;
  // Contact details Google knows. Optional: research stored before these
  // were fetched doesn't have them.
  website?: string | null;
  phone?: string | null;
  businessStatus?: string | null;
  rating: number | null;
  reviewCount: number | null;
  openingHours: string[];
  reviews: { rating: number | null; text: string; when: string | null }[];
};

export type Enrichment = {
  website: WebsiteInfo | null;
  kbo: KboInfo | null;
  google: GoogleInfo | null;
  jobs: string[];
  reviewSnippets: string[];
  signals: Signals;
  // Sources that failed or weren't configured, so you know what's missing.
  notes: string[];
};

// --- What the AI concludes -------------------------------------------------

export const analysisSchema = z.object({
  sector: z.enum(SECTORS).catch("andere"),
  score: z.coerce.number().int().min(1).max(5).catch(1),
  summary: z.string().default(""),
  painPoints: z
    .array(
      z.object({
        signal: z.string(),
        problem: z.string(),
        solution: z.string(),
        benefit: z.string(),
      }),
    )
    .max(2)
    .catch([]),
  hook: z.string().default(""),
  scoreReason: z.string().default(""),
  openQuestions: z.array(z.string()).max(4).catch([]),
});
export type Analysis = z.output<typeof analysisSchema>;

export const draftSchema = z.object({
  subject: z.string().trim().min(1).max(120),
  body: z.string().trim().min(1),
});

export const followUpSchema = z.object({ body: z.string().trim().min(1) });

// --- Action inputs ---------------------------------------------------------

export const prospectIdSchema = z.object({ prospectId: z.uuid() });

// Left out: keep what the outreach already has.
export const draftOptionsSchema = prospectIdSchema.extend({
  contactName: z.string().trim().max(100).nullable().optional(),
  salutation: z.enum(["u", "jullie"]).optional(),
});

export const saveDraftSchema = prospectIdSchema.extend({
  contactName: z.string().trim().max(100).nullable().default(null),
  recipientEmail: z.union([z.email(), z.literal("")]).nullable().default(null),
  salutation: z.enum(["u", "jullie"]),
  subject: z.string().trim().max(200).nullable().default(null),
  body: z.string().trim().max(10_000).nullable().default(null),
});
export type SaveDraftValues = z.input<typeof saveDraftSchema>;

export const sendSchema = prospectIdSchema.extend({
  contactName: z.string().trim().max(100).nullable().default(null),
  recipientEmail: z.email("Enter the address to send to"),
  salutation: z.enum(["u", "jullie"]),
  subject: z.string().trim().min(1, "Subject is required").max(200),
  body: z.string().trim().min(1, "Body is required").max(10_000),
  /** You confirm the person agreed to be mailed at this (personal) address. */
  personalConsent: z.boolean().default(false),
});

// --- Exclusion list and send settings ---------------------------------------

const DOMAIN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;

/** A full address, or a domain (with or without a leading @). */
export const exclusionSchema = z.object({
  value: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => v.replace(/^@/, ""))
    .refine(
      (v) => (v.includes("@") ? z.email().safeParse(v).success : DOMAIN.test(v)),
      "Enter an email address or a domain like example.be",
    ),
  reason: z.enum(["manual", "bounce"]).default("manual"),
  note: z.string().trim().max(200).optional(),
});
export type ExclusionValues = z.input<typeof exclusionSchema>;

export const exclusionIdSchema = z.object({ id: z.uuid() });

export const dailyLimitSchema = z.object({
  dailyLimit: z.coerce.number().int().min(1, "At least 1").max(50, "At most 50"),
});

export const regionsSchema = z.object({
  regions: z.array(z.enum(PROVINCES)).min(1, "Pick at least one province"),
});

export const assignUnmatchedSchema = z.object({
  messageId: z.uuid(),
  prospectId: z.uuid("Pick the prospect it belongs to"),
});

export const completeTaskSchema = z.object({
  taskId: z.uuid(),
  outcome: z.enum(["reached", "not_reached", "voicemail", "interested", "not_interested"]).optional(),
  note: z.string().trim().max(1_000).optional(),
});

export const skipTaskSchema = z.object({
  taskId: z.uuid(),
  note: z.string().trim().max(1_000).optional(),
});

export const bookingUrlSchema = z.object({
  bookingUrl: z.union([z.url("Enter a full link (https://…)"), z.literal("")]),
});
