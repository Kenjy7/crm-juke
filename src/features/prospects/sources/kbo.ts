import "server-only";
import { env } from "@/env";
import type { KboSearchConfig } from "../schemas";
import { ProspectSourceError, type FoundProspect, type SourceBatch } from "./types";

// KBO / CBE through CBEAPI.be (https://cbeapi.be/en/docs). The API can
// list companies per postal code but not filter on activity or start
// date, so we page through each postal code and filter here. A big
// postal code takes several runs: the cursor remembers where we were.

const BASE = "https://cbeapi.be/api/v1";
const PER_PAGE = 100;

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

export type KboCursor = { postCodeIndex: number; page: number };

export function isKboConfigured() {
  return Boolean(env.CBEAPI_KEY);
}

function matches(c: CbeCompany, config: KboSearchConfig, cutoff: string | null) {
  if (c.status && c.status !== "active") return false;
  if (cutoff && (!c.start_date || c.start_date < cutoff)) return false;
  if (config.naceCodes.length === 0) return true;
  // Prefix match, so "96" covers every 96xxx activity.
  return (c.nace_activities ?? []).some((a) =>
    config.naceCodes.some((code) => a.code.startsWith(code)),
  );
}

function description(d: string | string[] | undefined) {
  return (Array.isArray(d) ? d[0] : d) ?? null;
}

function toProspect(c: CbeCompany): FoundProspect {
  const a = c.address ?? {};
  const main =
    c.nace_activities?.find((n) => n.classification === "main") ??
    c.nace_activities?.[0];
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
  let { postCodeIndex, page } = cursor ?? { postCodeIndex: 0, page: 1 };

  while (postCodeIndex < config.postCodes.length) {
    if (Date.now() > deadline) {
      return { found, cursor: { postCodeIndex, page } };
    }
    const params = new URLSearchParams({
      post_code: config.postCodes[postCodeIndex]!,
      page: String(page),
      per_page: String(PER_PAGE),
      lang: "nl",
    });
    const res = await fetch(`${BASE}/company/search?${params}`, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${env.CBEAPI_KEY}`,
      },
    });
    if (res.status === 429) {
      // Daily quota spent: keep the cursor and try again next run.
      return { found, cursor: { postCodeIndex, page } };
    }
    if (!res.ok) {
      const body = await res.text();
      throw new ProspectSourceError(`CBEAPI ${res.status}: ${body.slice(0, 300)}`);
    }
    const data = (await res.json()) as Page;
    for (const c of data.data ?? []) {
      if (matches(c, config, cutoff)) found.push(toProspect(c));
    }

    const last = data.meta?.last_page ?? page;
    if (page < last && (data.data?.length ?? 0) > 0) {
      page++;
    } else {
      postCodeIndex++;
      page = 1;
    }
  }
  return { found, cursor: null };
}
