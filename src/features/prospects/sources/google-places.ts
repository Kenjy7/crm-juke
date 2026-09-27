import "server-only";
import { env } from "@/env";
import type { GoogleSearchConfig } from "../schemas";
import { ProspectSourceError, type FoundProspect, type SourceBatch } from "./types";

// Google Places API (New) — Text Search. One query returns at most 60
// places over 3 pages, so a search always finishes in a single run.
// websiteUri / phone put the call on the Enterprise SKU (1,000 free calls
// a month); a weekly search costs 3 calls.

const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";
const MAX_PAGES = 3;

const FIELD_MASK = [
  "places.id",
  "places.displayName",
  "places.primaryTypeDisplayName",
  "places.businessStatus",
  "places.websiteUri",
  "places.nationalPhoneNumber",
  "places.internationalPhoneNumber",
  "places.addressComponents",
  "places.shortFormattedAddress",
  "places.googleMapsUri",
  "nextPageToken",
].join(",");

type AddressComponent = { longText?: string; shortText?: string; types?: string[] };

type Place = {
  id: string;
  displayName?: { text?: string };
  primaryTypeDisplayName?: { text?: string };
  businessStatus?: string;
  websiteUri?: string;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  addressComponents?: AddressComponent[];
  shortFormattedAddress?: string;
  googleMapsUri?: string;
};

export function isGooglePlacesConfigured() {
  return Boolean(env.GOOGLE_PLACES_API_KEY);
}

function component(p: Place, type: string, short = false) {
  const c = p.addressComponents?.find((a) => a.types?.includes(type));
  return (short ? c?.shortText : c?.longText) ?? null;
}

function toProspect(p: Place): FoundProspect | null {
  const name = p.displayName?.text?.trim();
  if (!name) return null;
  const street = component(p, "route");
  const number = component(p, "street_number");
  return {
    externalId: p.id,
    name,
    category: p.primaryTypeDisplayName?.text ?? null,
    website: p.websiteUri ?? null,
    email: null,
    phone: p.internationalPhoneNumber ?? p.nationalPhoneNumber ?? null,
    vatNumber: null,
    foundedOn: null,
    mapsUrl: p.googleMapsUri ?? null,
    addressLine1: street ? [street, number].filter(Boolean).join(" ") : null,
    postalCode: component(p, "postal_code"),
    city: component(p, "locality") ?? component(p, "postal_town"),
    country: component(p, "country", true),
  };
}

export async function searchGooglePlaces(
  config: GoogleSearchConfig,
): Promise<SourceBatch> {
  if (!env.GOOGLE_PLACES_API_KEY) {
    throw new ProspectSourceError("GOOGLE_PLACES_API_KEY is not set");
  }

  const found: FoundProspect[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": env.GOOGLE_PLACES_API_KEY,
        "X-Goog-FieldMask": FIELD_MASK,
      },
      body: JSON.stringify({
        textQuery: config.query,
        languageCode: "nl",
        regionCode: "BE",
        pageSize: 20,
        ...(pageToken ? { pageToken } : {}),
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new ProspectSourceError(
        `Google Places ${res.status}: ${body.slice(0, 300)}`,
      );
    }
    const data = (await res.json()) as {
      places?: Place[];
      nextPageToken?: string;
    };
    for (const place of data.places ?? []) {
      if (place.businessStatus && place.businessStatus !== "OPERATIONAL") {
        continue;
      }
      if (config.onlyWithoutWebsite && place.websiteUri) continue;
      const p = toProspect(place);
      if (p) found.push(p);
    }
    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }
  return { found, cursor: null };
}
