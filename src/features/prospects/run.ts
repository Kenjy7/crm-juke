import "server-only";
import { and, eq, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  companies,
  prospects,
  prospectSearches,
  type ProspectSearch,
} from "@/lib/db/schema";
import { exclusionReason } from "./filters";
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

// Mail providers: a shared gmail.com says nothing about the business.
const FREE_MAIL =
  /^(gmail|googlemail|hotmail|outlook|live|msn|yahoo|icloud|me|telenet|skynet|proximus|scarlet|pandora|base|mail|gmx|protonmail|proton|edpnet|orange|voo|belgacom|wp)\./;

const emailDomain = (email: string | null | undefined) => {
  const d = email?.split("@")[1]?.trim().toLowerCase() ?? "";
  return d && !FREE_MAIL.test(d) ? d : "";
};

/**
 * Businesses a search must never suggest: everything already in the CRM
 * (also deleted companies) and every prospect that was ever dismissed,
 * from any source. Matched on VAT number, website or mail domain, mail
 * address, phone and name, so the same owner's second company (same
 * domain) is caught too.
 *
 * A rejected business only comes back when *they* show a warm signal:
 * mailing us (auto-lead), filling in a form, or you adding it by hand as
 * research. None of those go through saved searches.
 */
async function loadBlocked(workspaceId: string) {
  const [companyRows, dismissedRows] = await Promise.all([
    db
      .select({
        name: companies.name,
        website: companies.website,
        vatNumber: companies.vatNumber,
        email: companies.email,
        phone: companies.phone,
      })
      .from(companies)
      // Deleted companies included: deleting one shouldn't invite it back.
      .where(eq(companies.workspaceId, workspaceId)),
    db
      .select({
        name: prospects.name,
        website: prospects.website,
        vatNumber: prospects.vatNumber,
        email: prospects.email,
        phone: prospects.phone,
      })
      .from(prospects)
      .where(and(eq(prospects.workspaceId, workspaceId), eq(prospects.status, "dismissed"))),
  ]);
  const rows = [...companyRows, ...dismissedRows];
  return {
    vat: new Set(rows.map((r) => digits(r.vatNumber)).filter(Boolean)),
    domains: new Set(
      rows.flatMap((r) => [domainOf(r.website), emailDomain(r.email)]).filter(Boolean),
    ),
    emails: new Set(rows.map((r) => r.email?.trim().toLowerCase() ?? "").filter(Boolean)),
    // Last 9 digits: +32 475… and 0475… are the same number.
    phones: new Set(rows.map((r) => digits(r.phone).slice(-9)).filter((p) => p.length === 9)),
    names: new Set(rows.map((r) => r.name.trim().toLowerCase())),
  };
}

type Blocked = Awaited<ReturnType<typeof loadBlocked>>;

function isBlocked(p: FoundProspect, b: Blocked) {
  if (p.vatNumber && b.vat.has(digits(p.vatNumber))) return true;
  const site = domainOf(p.website);
  if (site && b.domains.has(site)) return true;
  const mailDomain = emailDomain(p.email);
  if (mailDomain && b.domains.has(mailDomain)) return true;
  if (p.email && b.emails.has(p.email.trim().toLowerCase())) return true;
  const phone = digits(p.phone).slice(-9);
  if (phone.length === 9 && b.phones.has(phone)) return true;
  return b.names.has(p.name.trim().toLowerCase());
}

async function storeFound(search: ProspectSearch, found: FoundProspect[]) {
  if (found.length === 0) return 0;
  const blocked = await loadBlocked(search.workspaceId);
  const fresh = found.filter((p) => !isBlocked(p, blocked) && !exclusionReason(p));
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
    // Never-run searches first: with plain ascending order Postgres puts
    // them last, behind KBO scans that use up every run's budget.
    .orderBy(sql`${prospectSearches.lastRunAt} asc nulls first`);

  const results = [];
  for (const search of due) {
    if (Date.now() > deadline - 2_000) break;
    results.push({ id: search.id, ...(await runProspectSearch(search, deadline)) });
  }
  return { ran: results.length, due: due.length, results };
}
