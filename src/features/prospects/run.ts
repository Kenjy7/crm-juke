import "server-only";
import { and, asc, eq, isNotNull, isNull, lt, or } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  companies,
  prospects,
  prospectSearches,
  type ProspectSearch,
} from "@/lib/db/schema";
import {
  googleSearchConfigSchema,
  kboSearchConfigSchema,
} from "./schemas";
import { searchGooglePlaces } from "./sources/google-places";
import { searchKbo, type KboCursor } from "./sources/kbo";
import type { FoundProspect, SourceBatch } from "./sources/types";

// Runs saved prospect searches with the service-role db (cron has no
// user); every write is scoped by the search's workspaceId explicitly.

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
// Netlify kills a function at ~26s. Leave room for the final writes.
const RUN_BUDGET_MS = 18_000;

const digits = (s: string | null | undefined) => (s ?? "").replace(/\D/g, "");

function domainOf(url: string | null | undefined) {
  if (!url) return "";
  return url
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]!;
}

/**
 * What the CRM already knows, so a search doesn't suggest existing
 * companies: VAT numbers, website domains and names.
 */
async function loadKnownCompanies(workspaceId: string) {
  const rows = await db
    .select({
      name: companies.name,
      website: companies.website,
      vatNumber: companies.vatNumber,
    })
    .from(companies)
    .where(and(eq(companies.workspaceId, workspaceId), isNull(companies.deletedAt)));
  return {
    vat: new Set(rows.map((r) => digits(r.vatNumber)).filter(Boolean)),
    domains: new Set(rows.map((r) => domainOf(r.website)).filter(Boolean)),
    names: new Set(rows.map((r) => r.name.trim().toLowerCase())),
  };
}

type Known = Awaited<ReturnType<typeof loadKnownCompanies>>;

function isKnown(p: FoundProspect, known: Known) {
  if (p.vatNumber && known.vat.has(digits(p.vatNumber))) return true;
  const d = domainOf(p.website);
  if (d && known.domains.has(d)) return true;
  return known.names.has(p.name.trim().toLowerCase());
}

async function storeFound(search: ProspectSearch, found: FoundProspect[]) {
  if (found.length === 0) return 0;
  const known = await loadKnownCompanies(search.workspaceId);
  const fresh = found.filter((p) => !isKnown(p, known));
  if (fresh.length === 0) return 0;
  const inserted = await db
    .insert(prospects)
    .values(
      fresh.map((p) => ({
        ...p,
        workspaceId: search.workspaceId,
        searchId: search.id,
        source: search.source,
      })),
    )
    // Seen before (maybe dismissed): leave it alone.
    .onConflictDoNothing({
      target: [prospects.workspaceId, prospects.source, prospects.externalId],
    })
    .returning({ id: prospects.id });
  return inserted.length;
}

export type SearchRunResult = {
  added: number;
  finished: boolean;
  error?: string;
};

export async function runProspectSearch(
  search: ProspectSearch,
  deadline = Date.now() + RUN_BUDGET_MS,
): Promise<SearchRunResult> {
  const resuming = search.cursor !== null;
  try {
    let batch: SourceBatch;
    if (search.source === "google_places") {
      batch = await searchGooglePlaces(googleSearchConfigSchema.parse(search.config));
    } else {
      batch = await searchKbo(
        kboSearchConfigSchema.parse(search.config),
        (search.cursor as KboCursor | null) ?? null,
        deadline,
      );
    }
    const added = await storeFound(search, batch.found);
    // A resumed round adds to the count of the round it continues.
    const roundCount = (resuming ? (search.lastFoundCount ?? 0) : 0) + added;

    await db
      .update(prospectSearches)
      .set({
        cursor: batch.cursor,
        lastFoundCount: roundCount,
        lastError: null,
        // lastRunAt marks the start of a round; only a fresh round moves it,
        // so the weekly schedule counts from when the round began.
        ...(resuming ? {} : { lastRunAt: new Date() }),
      })
      .where(eq(prospectSearches.id, search.id));
    return { added, finished: batch.cursor === null };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Search failed";
    await db
      .update(prospectSearches)
      .set({
        lastError: message.slice(0, 500),
        ...(resuming ? {} : { lastRunAt: new Date() }),
      })
      .where(eq(prospectSearches.id, search.id));
    return { added: 0, finished: true, error: message };
  }
}

/**
 * Cron entry point: continues unfinished rounds first, then starts
 * searches whose last round began more than a week ago, until the time
 * budget runs out.
 */
export async function runDueProspectSearches() {
  const deadline = Date.now() + RUN_BUDGET_MS;
  const weekAgo = new Date(Date.now() - WEEK_MS);
  const due = await db
    .select()
    .from(prospectSearches)
    .where(
      and(
        eq(prospectSearches.autoRun, true),
        or(
          isNotNull(prospectSearches.cursor),
          isNull(prospectSearches.lastRunAt),
          lt(prospectSearches.lastRunAt, weekAgo),
        ),
      ),
    )
    .orderBy(asc(prospectSearches.lastRunAt));

  const results = [];
  for (const search of due) {
    if (Date.now() > deadline - 2_000) break;
    results.push({ id: search.id, ...(await runProspectSearch(search, deadline)) });
  }
  return { ran: results.length, due: due.length, results };
}
