// The checks every outreach mail passes right before it goes out. Pure: the
// send job gathers the facts, this decides. No server-only import, so the
// tests can load it.

export type SendFacts = {
  /**
   * "sequence": a cold first mail or follow-up — every check applies.
   * "reply": an approved answer to someone who wrote back — only the
   * opt-out, bounce and exclusion checks apply; the daily limit and the
   * sequence checks are for cold mail.
   */
  kind: "sequence" | "reply";
  /** The lead asked not to be mailed (unsubscribe link or marked by hand). */
  optedOut: boolean;
  /** Mail to this address bounced before. */
  bounced: boolean;
  /** The lead or its company is already a customer. */
  isCustomer: boolean;
  /** The address or its domain is on the exclusion list. */
  excluded: boolean;
  sequenceStatus: string;
  /** Something came in from this lead since the previous mail. */
  repliedSinceLastMail: boolean;
  sentToday: number;
  dailyLimit: number;
  /** The address already sits in another outreach that was mailed or is live. */
  inOtherSequence: boolean;
  /** The address belongs to a person (jan@…), not a shared inbox (info@…). */
  personalAddress: boolean;
  /** You recorded that this person agreed to be mailed at this address. */
  consent: boolean;
  /** Province from the lead's postal code; null when unknown or abroad. */
  province: Province | null;
  /** The provinces outreach may mail (outreach settings). */
  regions: readonly Province[];
  /** Known headcount of the business; null when unknown. */
  employees: number | null;
};

export type SendCheck =
  | "opted_out"
  | "bounced"
  | "customer"
  | "excluded"
  | "sequence_not_active"
  | "replied"
  | "daily_limit"
  | "other_sequence"
  | "personal_address"
  | "region"
  | "not_kmo";

export const SEND_CHECK_LABELS: Record<SendCheck, string> = {
  opted_out: "They asked not to be mailed anymore.",
  bounced: "Mail to this address bounced before.",
  customer: "They are already a customer.",
  excluded: "The address or its domain is on the exclusion list.",
  sequence_not_active: "The sequence is no longer active.",
  replied: "They wrote back since the previous mail.",
  daily_limit: "Daily send limit reached.",
  other_sequence: "This address is already in another outreach sequence.",
  personal_address:
    "A personal address: cold mail only goes to shared inboxes (info@, contact@…) unless you record their consent.",
  region: "Outside the outreach regions, or no Belgian postal code known.",
  not_kmo: "Not an SME: 250 or more employees.",
};

export type SendDecision =
  | { action: "send" }
  // Not now, but the mail stays in the queue (the daily limit resets).
  | { action: "wait"; check: SendCheck }
  // Never: the mail is taken out of the queue and the reason logged.
  | { action: "block"; check: SendCheck };

/**
 * The six checks in the order of the spec, with the lead filters (personal
 * address, region, SME) right after the exclusion list. The first failure
 * decides.
 */
export function decideSend(f: SendFacts): SendDecision {
  // 1. Not opted out, not bounced, not a customer.
  if (f.optedOut) return { action: "block", check: "opted_out" };
  if (f.bounced) return { action: "block", check: "bounced" };
  if (f.kind === "reply") {
    // Checks 2 applies; 3-6 (and the customer rule) are about cold mail.
    if (f.excluded) return { action: "block", check: "excluded" };
    return { action: "send" };
  }
  if (f.isCustomer) return { action: "block", check: "customer" };
  // 2. Not on the exclusion list.
  if (f.excluded) return { action: "block", check: "excluded" };
  // Lead filters: who cold mail may go to at all.
  if (f.personalAddress && !f.consent) return { action: "block", check: "personal_address" };
  if (!f.province || !f.regions.includes(f.province)) return { action: "block", check: "region" };
  if (!isSme(f.employees)) return { action: "block", check: "not_kmo" };
  // 3. The sequence is still active.
  if (f.sequenceStatus !== "active") return { action: "block", check: "sequence_not_active" };
  // 4. Nothing came in since the previous mail.
  if (f.repliedSinceLastMail) return { action: "block", check: "replied" };
  // 5. Under the daily limit.
  if (f.sentToday >= f.dailyLimit) return { action: "wait", check: "daily_limit" };
  // 6. Not in another sequence.
  if (f.inOtherSequence) return { action: "block", check: "other_sequence" };
  return { action: "send" };
}

export const domainOf = (email: string) => email.trim().toLowerCase().split("@")[1] ?? "";

/** An exclusion entry is a full address or a bare domain (`example.be`). */
export function isExcluded(email: string, entries: readonly string[]) {
  const address = email.trim().toLowerCase();
  const domain = domainOf(address);
  return entries.some((raw) => {
    const e = raw.trim().toLowerCase().replace(/^@/, "");
    return e.includes("@") ? e === address : e === domain || domain.endsWith(`.${e}`);
  });
}

// --- Lead filters -----------------------------------------------------------

export const PROVINCES = [
  "antwerpen",
  "limburg",
  "oost_vlaanderen",
  "vlaams_brabant",
  "west_vlaanderen",
  "brussel",
  "waals_brabant",
  "henegouwen",
  "luik",
  "luxemburg",
  "namen",
] as const;
export type Province = (typeof PROVINCES)[number];

export const PROVINCE_LABELS: Record<Province, string> = {
  antwerpen: "Antwerpen",
  limburg: "Limburg",
  oost_vlaanderen: "Oost-Vlaanderen",
  vlaams_brabant: "Vlaams-Brabant",
  west_vlaanderen: "West-Vlaanderen",
  brussel: "Brussel",
  waals_brabant: "Waals-Brabant",
  henegouwen: "Henegouwen",
  luik: "Luik",
  luxemburg: "Luxemburg",
  namen: "Namen",
};

export const DEFAULT_REGIONS: readonly Province[] = ["vlaams_brabant", "limburg"];

// Belgian postal code ranges per province (bpost).
const POSTAL_RANGES: [number, number, Province][] = [
  [1000, 1299, "brussel"],
  [1300, 1499, "waals_brabant"],
  [1500, 1999, "vlaams_brabant"],
  [2000, 2999, "antwerpen"],
  [3000, 3499, "vlaams_brabant"],
  [3500, 3999, "limburg"],
  [4000, 4999, "luik"],
  [5000, 5999, "namen"],
  [6000, 6599, "henegouwen"],
  [6600, 6999, "luxemburg"],
  [7000, 7999, "henegouwen"],
  [8000, 8999, "west_vlaanderen"],
  [9000, 9999, "oost_vlaanderen"],
];

/** "3500" → "limburg"; null for a foreign or unreadable postal code. */
export function provinceOf(postalCode: string | null, country: string | null = "BE"): Province | null {
  if (country && country.toUpperCase() !== "BE") return null;
  const m = /^\s*(?:B-?\s*)?(\d{4})\s*$/i.exec(postalCode ?? "");
  if (!m) return null;
  const n = Number(m[1]);
  return POSTAL_RANGES.find(([from, to]) => n >= from && n <= to)?.[2] ?? null;
}

// The one list of shared inboxes: the send checks, the warm check and the
// research all read it through isGenericAddress.
const SHARED_INBOX =
  /^(info|contact|hallo|hello|welkom|mail|office|admin|sales|support|service|klantendienst|boekhouding|facturatie|administratie|receptie|onthaal|praktijk|kantoor|team|bestellingen|reservaties?|secretariaat|algemeen|post|jobs|vacatures|noreply|no-reply)$/;

/**
 * A shared inbox (info@, contact@, info.leuven@) or the business's own name
 * as the address (bakkerijjansen@bakkerijjansen.be) — not a natural person.
 * Anything else counts as personal: when in doubt, the strict side.
 */
export function isGenericAddress(email: string) {
  const [local = "", domain = ""] = email.trim().toLowerCase().split("@");
  if (!local || !domain) return false;
  const head = local.split(/[._-]/)[0]!;
  if (SHARED_INBOX.test(local) || SHARED_INBOX.test(head)) return true;
  const name = domain.split(".")[0]!.replace(/-/g, "");
  return name.length >= 3 && local.replace(/[._-]/g, "") === name;
}

/** SME: fewer than 250 employees. An unknown headcount counts as one. */
export const isSme = (employees: number | null) => employees === null || employees < 250;

/** Random pause between two sends: 2 to 8 minutes. */
export function sendPauseMs(random = Math.random) {
  return Math.round((2 + random() * 6) * 60_000);
}

/**
 * Puts the unsubscribe link in the mail: on the opt-out line when the draft
 * still has it, otherwise as its own line above the signature (or at the
 * end).
 */
export function withUnsubscribeLink(
  body: string,
  url: string,
  optOutLine: string,
  signatureStart: string,
) {
  const linked = `${optOutLine}\nAfmelden: ${url}`;
  if (body.includes(optOutLine)) return body.replace(optOutLine, linked);
  const sig = body.lastIndexOf(signatureStart);
  if (sig > 0) return `${body.slice(0, sig).trimEnd()}\n\n${linked}\n\n${body.slice(sig)}`;
  return `${body.trimEnd()}\n\n${linked}`;
}
