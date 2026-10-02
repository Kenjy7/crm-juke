import type { Enrichment, Sector } from "@/features/outreach/schemas";
import { isGenericAddress } from "@/features/outreach/send-rules";
import type { Fit } from "./learning";

// How warm a prospect is, 0–100: a business in a sector Juke serves, that
// you can actually reach, that shows work Juke could take over, and that is
// a real, active business but not a chain. Every point comes with a reason
// you can read, so a score is never a black box.
//
// Pure: the warm check (qualify.ts) feeds it what enrichment found.

/** From here a prospect counts as warm: top of the list, auto-analysed. */
export const WARM_THRESHOLD = 60;

export type WarmthReason = { positive: boolean; text: string };
export type Warmth = { score: number; reasons: WarmthReason[]; closed: boolean };

// Sectors where customers book appointments: no online booking there is a
// pain point, elsewhere it says nothing.
const BOOKING_SECTORS: Sector[] = ["horeca", "zorg_welzijn", "persoonlijke_diensten"];

// NACE prefixes per sector Juke has an angle for (see outreach/prompts.ts).
const SECTOR_NACE: [string, Sector][] = [
  ["56", "horeca"],
  ["55", "horeca"],
  ["69", "vrije_beroepen"],
  ["6622", "vrije_beroepen"],
  ["683", "vrije_beroepen"],
  ["70", "vrije_beroepen"],
  ["71", "vrije_beroepen"],
  ["7830", "vrije_beroepen"],
  ["41", "bouw_installatie"],
  ["42", "bouw_installatie"],
  ["43", "bouw_installatie"],
  ["47", "retail"],
  ["86", "zorg_welzijn"],
  ["87", "zorg_welzijn"],
  ["88", "zorg_welzijn"],
  ["75", "zorg_welzijn"],
  ["9602", "persoonlijke_diensten"],
  ["9604", "persoonlijke_diensten"],
];

// The same by the words Google and the KBO use.
const SECTOR_WORDS: [RegExp, Sector][] = [
  [/restaurant|eetgelegenhe|café|cafe|bar\b|brasserie|hotel|catering|traiteur|frituur|bistro/i, "horeca"],
  [
    /accountan|boekhoud|belasting|fiscal|advocat|notari|makelaar|vastgoed|immo|syndic|verzekering|architect|ingenieur|consult|advies|interim|uitzend|rekruter/i,
    "vrije_beroepen",
  ],
  [/bouw|aannem|installat|loodgiet|elektric|schrijnwerk|dakwerk|stukado|schilder|sanitair|verwarming|renovat/i, "bouw_installatie"],
  [/winkel|detailhandel|kleinhandel|boetiek|shop|store/i, "retail"],
  [/tandarts|kinesi|dokter|huisarts|\barts\b|praktijk|psycholo|therapeut|zorg|apothe|dierenarts|osteopa|logoped|vroedvrouw/i, "zorg_welzijn"],
  [/kapper|kapsalon|schoonheid|beauty|nagel|barbier|barber|wellness|massage|tattoo/i, "persoonlijke_diensten"],
];

export function sectorOf(category: string | null, naceCodes: string[] = []): Sector | null {
  for (const code of naceCodes) {
    const hit = SECTOR_NACE.find(([prefix]) => code.startsWith(prefix));
    if (hit) return hit[1];
  }
  if (category) {
    const hit = SECTOR_WORDS.find(([re]) => re.test(category));
    if (hit) return hit[1];
  }
  return null;
}

const SECTOR_NAMES: Record<Sector, string> = {
  horeca: "hospitality",
  vrije_beroepen: "office or practice",
  bouw_installatie: "construction / installation",
  retail: "retail",
  zorg_welzijn: "care",
  persoonlijke_diensten: "personal services",
  andere: "other",
};

export type WarmthInput = {
  prospect: {
    category: string | null;
    email: string | null;
    phone: string | null;
    foundedOn: string | null;
  };
  enrichment: Enrichment;
  /** The best address found, if any (see outreach/enrich suggestRecipient). */
  recipientEmail: string | null;
  /** What the learner makes of it, when it has enough history. */
  fit: Fit | null;
  now?: Date;
};

export function computeWarmth({ prospect, enrichment: e, recipientEmail, fit, now = new Date() }: WarmthInput): Warmth {
  const parts: { points: number; reason: WarmthReason | null }[] = [];
  const add = (points: number, text: string | null) =>
    parts.push({ points, reason: text ? { positive: points >= 0, text } : null });

  const closed =
    e.google?.businessStatus === "CLOSED_PERMANENTLY" ||
    (e.kbo?.status != null && !/^(active|actief)$/i.test(e.kbo.status));

  // Fit: a sector Juke has a concrete offer for.
  const sector = sectorOf(prospect.category, e.kbo?.nace.map((n) => n.code));
  if (sector && sector !== "andere") add(20, `Sector Juke serves (${SECTOR_NAMES[sector]})`);
  else add(0, null);

  // Reach: without a way in, nothing else matters.
  const email = recipientEmail ?? prospect.email;
  const phone = prospect.phone ?? e.kbo?.phone ?? e.google?.phone ?? e.website?.phones[0] ?? null;
  // Cold mail only goes to shared inboxes (send-rules.ts), so a personal
  // address alone barely counts: mailing it needs the person's consent.
  if (email && isGenericAddress(email)) add(20, "Shared inbox to mail (info@…)");
  else if (email) add(5, "Only a personal address: mailing it needs consent");
  if (phone) add(10, "Phone number");
  const unreachable = !email && !phone;
  if (unreachable) add(0, null);

  // Pain: work Juke could take over. Capped, so one loud site doesn't
  // outweigh not being reachable.
  const s = e.signals;
  const pain: [boolean, number, string][] = [
    [s.adminVacancy === true, 15, "Hiring for admin, planning or reception"],
    [s.phoneOnly === true, 12, "Only reachable by phone"],
    [s.pdfForms === true, 12, "Works with PDF forms"],
    [s.reachabilityComplaints === true, 12, "Reviews complain about reachability"],
    [s.digitalVacancy === true, 10, "Hiring for digital or AI"],
    [
      sector !== null && BOOKING_SECTORS.includes(sector) && s.hasWebsite === true && s.onlineBooking === false,
      10,
      "No online booking",
    ],
    [s.hasWebsite === true && s.contactForm === false, 5, "No contact form on the website"],
    [s.mobileFriendly === false, 5, "Website not mobile friendly"],
    [
      (e.website?.copyrightYear ?? now.getFullYear()) <= now.getFullYear() - 4,
      5,
      `Website not updated since ${e.website?.copyrightYear}`,
    ],
  ];
  let painLeft = 40;
  for (const [on, points, text] of pain) {
    if (!on || painLeft <= 0) continue;
    const p = Math.min(points, painLeft);
    painLeft -= p;
    add(p, text);
  }

  // Activity: real customers, but not a chain.
  const reviews = e.google?.reviewCount ?? 0;
  if (reviews >= 1000) add(-20, `Big or a chain (${reviews} Google reviews)`);
  else if (reviews >= 10) add(10, `Active business (${reviews} Google reviews)`);
  else if (reviews > 0) add(3, null);

  // Young companies still set up how they work.
  if (prospect.foundedOn) {
    const years = (now.getTime() - new Date(prospect.foundedOn).getTime()) / (365.25 * 86_400_000);
    if (years >= 0 && years <= 2) add(5, `Started recently (${prospect.foundedOn.slice(0, 4)})`);
  }

  // What you did with similar prospects before. The learner's score is a
  // plain chance and most prospects get skipped, so it's low for nearly
  // everyone; only its clear verdicts count: a trait you keep rejecting,
  // or traits that only ever worked out.
  if (fit) {
    const against = fit.hints.find((h) => !h.positive);
    const forIt = fit.hints.find((h) => h.positive);
    if (fit.weak && against) add(-10, against.text);
    else if (forIt && !against) add(5, forIt.text);
  }

  let score = parts.reduce((sum, p) => sum + p.points, 0);
  if (unreachable) score = Math.min(score, 25);
  score = Math.max(0, Math.min(100, Math.round(score)));

  const reasons = parts
    .filter((p): p is { points: number; reason: WarmthReason } => p.reason !== null)
    .sort((a, b) => Math.abs(b.points) - Math.abs(a.points))
    .map((p) => p.reason);
  if (unreachable) reasons.unshift({ positive: false, text: "No email or phone found" });
  if (closed) reasons.unshift({ positive: false, text: "Closed according to Google or the KBO" });

  return { score: closed ? 0 : score, reasons: reasons.slice(0, 5), closed };
}
