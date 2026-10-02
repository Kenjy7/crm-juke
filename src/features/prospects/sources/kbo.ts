import "server-only";
import { env } from "@/env";
import { exclusionReason } from "../filters";
import type { KboSearchConfig } from "../schemas";
import { ProspectSourceError, type FoundProspect, type SourceBatch } from "./types";

// KBO / CBE through CBEAPI.be (https://cbeapi.be/en/docs). The API can
// list companies per postal code but not filter on activity or start
// date, so we page through each postal code and filter here. A big
// postal code takes several runs: the cursor remembers where we were.
//
// Pages hold 25 companies (per_page is ignored), sorted by company
// number, so oldest first. With a "founded within" filter we walk a
// postal code backwards from its last page and stop at the first page
// that only has older companies; otherwise a round wastes its whole
// budget and daily quota on decades-old companies.

const BASE = "https://cbeapi.be/api/v1";

type CbeCompany = {
  cbe_number: string;
  cbe_number_formatted?: string;
  denomination?: string;
  commercial_name?: string;
  status?: string;
  type?: string;
  start_date?: string;
  address?: {
    street?: string | null;
    street_number?: string | null;
    box?: string | null;
    post_code?: string | null;
    city?: string | null;
    country_code?: string | null;
  };
  contact_infos?: { email?: string | null; phone?: string | null; web?: string | null };
  nace_activities?: {
    code: string;
    description: string | string[];
    classification?: string;
  }[];
};

type Page = {
  data: CbeCompany[];
  meta?: { current_page: number; last_page: number };
};

// `newestFirst` marks a backwards walk; page 0 means "last page not
// looked up yet".
export type KboCursor = {
  postCodeIndex: number;
  page: number;
  newestFirst?: boolean;
};

export function isKboConfigured() {
  return Boolean(env.CBEAPI_KEY);
}

// What the company mainly does. A side activity on paper (a holding that
// also lists "management advice") says little about who they are, so a
// search only matches on this. Older records don't mark one; then every
// activity counts.
function mainActivities(c: CbeCompany) {
  const all = c.nace_activities ?? [];
  const main = all.filter((a) => a.classification === "main");
  return main.length > 0 ? main : all;
}

function matches(c: CbeCompany, config: KboSearchConfig, cutoff: string | null) {
  if (c.status && c.status !== "active") return false;
  if (cutoff && (!c.start_date || c.start_date < cutoff)) return false;
  const main = mainActivities(c);
  const name = (c.commercial_name || c.denomination || "").trim();
  if (exclusionReason({ name, category: null, mainNace: main.map((a) => a.code) })) return false;
  if (config.naceCodes.length === 0) return true;
  // Prefix match, so "96" covers every 96xxx activity.
  return main.some((a) => config.naceCodes.some((code) => a.code.startsWith(code)));
}

function description(d: string | string[] | undefined) {
  return (Array.isArray(d) ? d[0] : d) ?? null;
}

function toProspect(c: CbeCompany): FoundProspect {
  const a = c.address ?? {};
  const main = mainActivities(c)[0];
  const web = c.contact_infos?.web?.trim() || null;
  return {
    externalId: c.cbe_number,
    name: (c.commercial_name || c.denomination || c.cbe_number).trim(),
    category: main ? description(main.description) : null,
    website: web && !/^https?:\/\//i.test(web) ? `https://${web}` : web,
    email: c.contact_infos?.email?.trim().toLowerCase() || null,
    phone: c.contact_infos?.phone?.trim() || null,
    vatNumber: `BE${c.cbe_number.replace(/\D/g, "").padStart(10, "0")}`,
    foundedOn: c.start_date ?? null,
    mapsUrl: null,
    addressLine1: a.street
      ? [a.street, a.street_number, a.box ? `bus ${a.box}` : null]
          .filter(Boolean)
          .join(" ")
      : null,
    postalCode: a.post_code ?? null,
    city: a.city ?? null,
    country: a.country_code ?? "BE",
  };
}

/**
 * Fetches pages until `deadline` (epoch ms) and returns what matched plus
 * a cursor when postal codes remain.
 */
export async function searchKbo(
  config: KboSearchConfig,
  cursor: KboCursor | null,
  deadline: number,
): Promise<SourceBatch> {
  if (!env.CBEAPI_KEY) {
    throw new ProspectSourceError("CBEAPI_KEY is not set");
  }

  const cutoff = config.foundedWithinDays
    ? new Date(Date.now() - config.foundedWithinDays * 86_400_000)
        .toISOString()
        .slice(0, 10)
    : null;

  const found: FoundProspect[] = [];
  const newestFirst = cutoff !== null;
  let { postCodeIndex, page } = cursor ?? { postCodeIndex: 0, page: 0 };
  // A cursor from the other walking direction can't be resumed: restart
  // that postal code.
  if (cursor && (cursor.newestFirst ?? false) !== newestFirst) page = 0;
  if (!newestFirst && page === 0) page = 1;

  const fetchPage = async (n: number) => {
    const params = new URLSearchParams({
      post_code: config.postCodes[postCodeIndex]!,
      page: String(n),
      lang: "nl",
    });
    const res = await fetch(`${BASE}/company/search?${params}`, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${env.CBEAPI_KEY}`,
      },
    });
    // Daily quota spent: keep the cursor and try again next run.
    if (res.status === 429) return null;
    if (!res.ok) {
      const body = await res.text();
      throw new ProspectSourceError(`CBEAPI ${res.status}: ${body.slice(0, 300)}`);
    }
    return (await res.json()) as Page;
  };

  while (postCodeIndex < config.postCodes.length) {
    const pause = { found, cursor: { postCodeIndex, page, newestFirst } };
    if (Date.now() > deadline) return pause;

    if (page === 0) {
      // Page 1 only tells us where the last (newest) page is.
      const first = await fetchPage(1);
      if (!first) return pause;
      page = Math.max(first.meta?.last_page ?? 1, 1);
      continue;
    }

    const data = await fetchPage(page);
    if (!data) return pause;
    const rows = data.data ?? [];
    for (const c of rows) {
      if (matches(c, config, cutoff)) found.push(toProspect(c));
    }

    let postCodeDone: boolean;
    if (newestFirst) {
      const allOlder = rows.every((c) => !c.start_date || c.start_date < cutoff!);
      postCodeDone = page <= 1 || allOlder;
      page--;
    } else {
      const last = data.meta?.last_page ?? page;
      postCodeDone = page >= last || rows.length === 0;
      page++;
    }
    if (postCodeDone) {
      postCodeIndex++;
      page = newestFirst ? 0 : 1;
    }
  }
  return { found, cursor: null };
}
