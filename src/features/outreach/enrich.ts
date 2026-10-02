import "server-only";
import { env } from "@/env";
import type { Prospect } from "@/lib/db/schema";
import type { Enrichment, GoogleInfo, KboInfo, Signals } from "./schemas";
import { jobSignals, reachabilitySnippets, readWebsite, websiteSignals } from "./website";

// Gathers everything public about one prospect. Each source may fail on
// its own; what failed ends up in `notes` instead of stopping the rest.

async function lookupKbo(vatNumber: string): Promise<KboInfo | null> {
  if (!env.CBEAPI_KEY) return null;
  const number = vatNumber.replace(/\D/g, "").padStart(10, "0");
  const res = await fetch(`https://cbeapi.be/api/v1/company/${number}?lang=nl`, {
    headers: { Accept: "application/json", Authorization: `Bearer ${env.CBEAPI_KEY}` },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`KBO ${res.status}`);
  const { data } = (await res.json()) as {
    data?: {
      denomination?: string;
      commercial_name?: string | null;
      juridical_form?: string | null;
      start_date?: string | null;
      status?: string | null;
      contact_infos?: { email?: string | null; phone?: string | null; web?: string | null };
      nace_activities?: { code: string; description: string | string[]; nace_version?: string }[];
    };
  };
  if (!data) return null;
  // Same activity shows up per NACE version; keep the newest wording once.
  const nace = new Map<string, string>();
  for (const a of data.nace_activities ?? []) {
    if (a.nace_version === "Nace2003") continue;
    const d = Array.isArray(a.description) ? a.description[0] : a.description;
    if (d) nace.set(a.code, d);
  }
  return {
    number,
    name: data.commercial_name || data.denomination || null,
    legalForm: data.juridical_form ?? null,
    startDate: data.start_date ?? null,
    status: data.status ?? null,
    nace: [...nace].slice(0, 6).map(([code, description]) => ({ code, description })),
    website: data.contact_infos?.web?.trim() || null,
    email: data.contact_infos?.email?.trim().toLowerCase() || null,
    phone: data.contact_infos?.phone?.trim() || null,
  };
}

type Place = {
  id: string;
  displayName?: { text?: string };
  websiteUri?: string;
  internationalPhoneNumber?: string;
  nationalPhoneNumber?: string;
  businessStatus?: string;
  rating?: number;
  userRatingCount?: number;
  regularOpeningHours?: { weekdayDescriptions?: string[] };
  reviews?: {
    rating?: number;
    text?: { text?: string };
    originalText?: { text?: string };
    relativePublishTimeDescription?: string;
  }[];
};

// Reviews already put the call on the most expensive SKU, so the contact
// fields come along at no extra cost.
const PLACE_FIELDS =
  "id,displayName,rating,userRatingCount,reviews,regularOpeningHours.weekdayDescriptions,websiteUri,internationalPhoneNumber,nationalPhoneNumber,businessStatus";

function toGoogle(p: Place): GoogleInfo {
  return {
    placeId: p.id,
    website: p.websiteUri ?? null,
    phone: p.internationalPhoneNumber ?? p.nationalPhoneNumber ?? null,
    businessStatus: p.businessStatus ?? null,
    rating: p.rating ?? null,
    reviewCount: p.userRatingCount ?? null,
    openingHours: p.regularOpeningHours?.weekdayDescriptions ?? [],
    reviews: (p.reviews ?? [])
      .map((r) => ({
        rating: r.rating ?? null,
        text: (r.originalText?.text ?? r.text?.text ?? "").trim(),
        when: r.relativePublishTimeDescription ?? null,
      }))
      .filter((r) => r.text),
  };
}

// Place Details with reviews is a paid call, so this only runs when you ask
// to research a prospect, never in bulk.
async function lookupGoogle(prospect: Prospect): Promise<GoogleInfo | null> {
  const key = env.GOOGLE_PLACES_API_KEY;
  if (!key) return null;
  const headers = { "X-Goog-Api-Key": key, "Content-Type": "application/json" };

  if (prospect.source === "google_places") {
    const res = await fetch(
      `https://places.googleapis.com/v1/places/${encodeURIComponent(prospect.externalId)}?languageCode=nl`,
      { headers: { ...headers, "X-Goog-FieldMask": PLACE_FIELDS }, signal: AbortSignal.timeout(8_000) },
    );
    if (!res.ok) throw new Error(`Google ${res.status}`);
    return toGoogle((await res.json()) as Place);
  }

  // Found elsewhere (KBO): look the business up by name and town.
  const query = [prospect.name, prospect.city].filter(Boolean).join(" ");
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: {
      ...headers,
      "X-Goog-FieldMask": PLACE_FIELDS.split(",").map((f) => `places.${f}`).join(","),
    },
    body: JSON.stringify({ textQuery: query, languageCode: "nl", regionCode: "BE", pageSize: 1 }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) throw new Error(`Google ${res.status}`);
  const place = ((await res.json()) as { places?: Place[] }).places?.[0];
  if (!place) return null;
  // Only trust the hit when its name shares a word with ours.
  const words = (s: string) => new Set(s.toLowerCase().split(/\W+/).filter((w) => w.length > 2));
  const ours = words(prospect.name);
  const theirs = words(place.displayName?.text ?? "");
  if (![...ours].some((w) => theirs.has(w))) return null;
  return toGoogle(place);
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

// Mail providers, not company domains.
const FREE_MAIL =
  /^(gmail|googlemail|hotmail|outlook|live|msn|yahoo|icloud|me|telenet|skynet|proximus|scarlet|pandora|base|mail|gmx|protonmail|proton|edpnet|orange|voo|belgacom)\./;

/** info@bakkerij-jansen.be → https://bakkerij-jansen.be; null for gmail and co. */
function websiteFromEmail(email: string | null) {
  const domain = email?.split("@")[1]?.toLowerCase().trim();
  if (!domain || FREE_MAIL.test(domain)) return null;
  return `https://${domain}`;
}

export async function enrichProspect(prospect: Prospect): Promise<Enrichment> {
  const notes: string[] = [];

  const [kboResult, googleResult] = await Promise.allSettled([
    prospect.vatNumber ? lookupKbo(prospect.vatNumber) : Promise.resolve(null),
    lookupGoogle(prospect),
  ]);
  const kbo = kboResult.status === "fulfilled" ? kboResult.value : null;
  if (kboResult.status === "rejected") notes.push(`KBO lookup failed: ${message(kboResult.reason)}`);
  else if (!prospect.vatNumber) notes.push("No company number, so no KBO data.");
  else if (!env.CBEAPI_KEY) notes.push("CBEAPI_KEY is not set, so no KBO data.");

  const google = googleResult.status === "fulfilled" ? googleResult.value : null;
  if (googleResult.status === "rejected") notes.push(`Google lookup failed: ${message(googleResult.reason)}`);
  else if (!env.GOOGLE_PLACES_API_KEY) notes.push("GOOGLE_PLACES_API_KEY is not set, so no Google reviews.");
  else if (!google) notes.push("Not found on Google Maps.");

  const siteUrl =
    prospect.website ??
    kbo?.website ??
    google?.website ??
    websiteFromEmail(prospect.email ?? kbo?.email ?? null);
  let website: Enrichment["website"] = null;
  let site: Partial<Signals> = {};
  let jobs: string[] = [];
  if (siteUrl) {
    const read = await readWebsite(siteUrl);
    website = read.info;
    if (read.info.ok) {
      site = websiteSignals(read.pages, read.info);
      const j = jobSignals(read.jobsText);
      site.adminVacancy = j.adminVacancy;
      site.digitalVacancy = j.digitalVacancy;
      jobs = j.jobs;
    } else {
      notes.push(`Website could not be read: ${read.info.error ?? "unknown error"}`);
    }
  }

  const reviewSnippets = google ? reachabilitySnippets(google.reviews) : [];
  const signals: Signals = {
    // A site we know of but couldn't load is unknown, not missing.
    hasWebsite: website?.ok ? true : siteUrl ? null : false,
    onlineBooking: site.onlineBooking ?? null,
    // No website at all and a phone number: phone is the only way in.
    phoneOnly:
      site.phoneOnly ?? (!siteUrl && Boolean(prospect.phone ?? google?.phone) ? true : null),
    contactForm: site.contactForm ?? null,
    pdfForms: site.pdfForms ?? null,
    webshop: site.webshop ?? null,
    mobileFriendly: site.mobileFriendly ?? null,
    chatbot: site.chatbot ?? null,
    adminVacancy: site.adminVacancy ?? null,
    digitalVacancy: site.digitalVacancy ?? null,
    // Google only returns a handful of reviews, so "none found" is not "no".
    reachabilityComplaints: google ? (reviewSnippets.length > 0 ? true : null) : null,
  };

  return { website, kbo, google, jobs, reviewSnippets, signals, notes };
}

const GENERIC_INBOX =
  /^(info|contact|hallo|hello|welkom|mail|office|admin|jobs|vacatures|sales|support|boekhouding|facturatie|administratie|receptie|onthaal|praktijk|kantoor|team|bestellingen|reservaties|reservatie|noreply|no-reply)$/;

/** julie.otte@dentius.be → "Julie"; null for info@ and other shared inboxes. */
export function firstNameFromEmail(email: string | null) {
  const local = email?.split("@")[0]?.toLowerCase();
  if (!local || GENERIC_INBOX.test(local)) return null;
  const first = /^([a-z]{2,20})(?:[._-][a-z]{2,30})?$/.exec(local)?.[1];
  return first ? first[0]!.toUpperCase() + first.slice(1) : null;
}

/** Best guess at the address to write to: known email first, then the site's. */
export function suggestRecipient(prospect: Prospect, e: Enrichment | null) {
  if (prospect.email) return prospect.email;
  if (e?.kbo?.email) return e.kbo.email;
  const emails = e?.website?.emails ?? [];
  const host = (() => {
    try {
      return new URL(e?.website?.url ?? "").hostname.replace(/^www\./, "");
    } catch {
      return "";
    }
  })();
  // Prefer an address on the company's own domain, and a generic inbox
  // (info@, contact@) over a person's.
  const own = emails.filter((m) => host && m.endsWith(`@${host}`));
  const pool = own.length ? own : emails;
  return pool.find((m) => /^(info|contact|hallo|hello|welkom|mail|office|admin)@/.test(m)) ?? pool[0] ?? null;
}
