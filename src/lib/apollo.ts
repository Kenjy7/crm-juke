import "server-only";
import { env } from "@/env";

export function isApolloConfigured(): boolean {
  return Boolean(env.APOLLO_API_KEY);
}

const APOLLO_BASE = "https://api.apollo.io/api/v1";

type ApolloError = {
  ok: false;
  error: "not_configured" | "not_found" | "rate_limited" | "request_failed";
  message: string;
};

export type EnrichedOrganization = {
  ok: true;
  domain: string;
  name: string | null;
  websiteUrl: string | null;
  industry: string | null;
  employees: number | null;
  foundedYear: number | null;
  description: string | null;
  linkedinUrl: string | null;
  twitterUrl: string | null;
  city: string | null;
  country: string | null;
  phone: string | null;
};

export type EnrichedPerson = {
  ok: true;
  name: string | null;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  title: string | null;
  linkedinUrl: string | null;
  city: string | null;
  country: string | null;
  organizationName: string | null;
  organizationDomain: string | null;
};

function extractDomain(input: string): string {
  let s = input.trim().toLowerCase();
  if (!s) return "";
  s = s.replace(/^https?:\/\//, "").replace(/^www\./, "");
  s = s.split("/")[0];
  return s;
}

export async function enrichOrganization(
  websiteOrDomain: string,
): Promise<EnrichedOrganization | ApolloError> {
  if (!env.APOLLO_API_KEY) {
    return {
      ok: false,
      error: "not_configured",
      message: "APOLLO_API_KEY is not set.",
    };
  }
  const domain = extractDomain(websiteOrDomain);
  if (!domain) {
    return { ok: false, error: "not_found", message: "Invalid domain." };
  }

  try {
    const res = await fetch(
      `${APOLLO_BASE}/organizations/enrich?domain=${encodeURIComponent(domain)}`,
      {
        method: "GET",
        headers: {
          "Cache-Control": "no-cache",
          "Content-Type": "application/json",
          accept: "application/json",
          "x-api-key": env.APOLLO_API_KEY,
        },
        signal: AbortSignal.timeout(10_000),
      },
    );

    if (res.status === 429) {
      return {
        ok: false,
        error: "rate_limited",
        message: "Apollo rate limit reached.",
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        error: "request_failed",
        message: `Apollo returned ${res.status}`,
      };
    }

    const data = (await res.json()) as {
      organization?: {
        name?: string;
        website_url?: string;
        primary_domain?: string;
        industry?: string;
        estimated_num_employees?: number;
        founded_year?: number;
        short_description?: string;
        linkedin_url?: string;
        twitter_url?: string;
        city?: string;
        country?: string;
        phone?: string;
      };
    };

    const o = data.organization;
    if (!o) {
      return {
        ok: false,
        error: "not_found",
        message: "No organization found for this domain.",
      };
    }

    return {
      ok: true,
      domain: o.primary_domain ?? domain,
      name: o.name ?? null,
      websiteUrl: o.website_url ?? null,
      industry: o.industry ?? null,
      employees: o.estimated_num_employees ?? null,
      foundedYear: o.founded_year ?? null,
      description: o.short_description ?? null,
      linkedinUrl: o.linkedin_url ?? null,
      twitterUrl: o.twitter_url ?? null,
      city: o.city ?? null,
      country: o.country ?? null,
      phone: o.phone ?? null,
    };
  } catch (e) {
    return {
      ok: false,
      error: "request_failed",
      message: e instanceof Error ? e.message : "Unknown error",
    };
  }
}

export async function enrichPerson(args: {
  email?: string;
  firstName?: string;
  lastName?: string;
  domain?: string;
}): Promise<EnrichedPerson | ApolloError> {
  if (!env.APOLLO_API_KEY) {
    return {
      ok: false,
      error: "not_configured",
      message: "APOLLO_API_KEY is not set.",
    };
  }

  if (!args.email && !(args.firstName && args.lastName && args.domain)) {
    return {
      ok: false,
      error: "not_found",
      message: "Need either email, or first+last name with company domain.",
    };
  }

  const params = new URLSearchParams();
  if (args.email) params.set("email", args.email);
  if (args.firstName) params.set("first_name", args.firstName);
  if (args.lastName) params.set("last_name", args.lastName);
  if (args.domain) params.set("domain", extractDomain(args.domain));

  try {
    const res = await fetch(`${APOLLO_BASE}/people/match?${params.toString()}`, {
      method: "POST",
      headers: {
        "Cache-Control": "no-cache",
        "Content-Type": "application/json",
        accept: "application/json",
        "x-api-key": env.APOLLO_API_KEY,
      },
      signal: AbortSignal.timeout(10_000),
    });

    if (res.status === 429) {
      return {
        ok: false,
        error: "rate_limited",
        message: "Apollo rate limit reached.",
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        error: "request_failed",
        message: `Apollo returned ${res.status}`,
      };
    }

    const data = (await res.json()) as {
      person?: {
        name?: string;
        first_name?: string;
        last_name?: string;
        email?: string;
        title?: string;
        linkedin_url?: string;
        city?: string;
        country?: string;
        organization?: {
          name?: string;
          primary_domain?: string;
        };
      };
    };

    const p = data.person;
    if (!p) {
      return {
        ok: false,
        error: "not_found",
        message: "No matching person found.",
      };
    }

    return {
      ok: true,
      name: p.name ?? null,
      firstName: p.first_name ?? null,
      lastName: p.last_name ?? null,
      email: p.email ?? null,
      title: p.title ?? null,
      linkedinUrl: p.linkedin_url ?? null,
      city: p.city ?? null,
      country: p.country ?? null,
      organizationName: p.organization?.name ?? null,
      organizationDomain: p.organization?.primary_domain ?? null,
    };
  } catch (e) {
    return {
      ok: false,
      error: "request_failed",
      message: e instanceof Error ? e.message : "Unknown error",
    };
  }
}
