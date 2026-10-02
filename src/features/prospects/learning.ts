import type { DismissReason } from "./schemas";

// A small, explainable learner over your own review history. Every
// reviewed prospect is evidence for or against the traits it had
// (sector, place, website, reachability, the search that found it); new
// prospects are scored by how those traits fared before.
//
// The dismiss reason matters: it says *which* trait was wrong, so a
// "wrong area" dismissal only counts against the place, and "closed" or
// "already known" count against nothing. What happens after adding counts
// too: a lead that became a customer weighs double, one marked
// unqualified counts as a miss.

export type Trait = "cat" | "city" | "web" | "reach" | "search";

export type ReviewedProspect = {
  status: "added" | "dismissed";
  dismissReason: string | null;
  // Lead status of the contact the prospect became, when added.
  leadStatus: string | null;
  searchId: string | null;
  category: string | null;
  city: string | null;
  postalCode: string | null;
  website: string | null;
  phone: string | null;
  email: string | null;
};

export type ScorableProspect = Omit<
  ReviewedProspect,
  "status" | "dismissReason" | "leadStatus"
>;

type Stat = {
  // Weighted, for scoring.
  hits: number;
  misses: number;
  // Plain counts, for the hints you read.
  added: number;
  skipped: number;
  reasons: Partial<Record<DismissReason, number>>;
};

export type FitHint = { positive: boolean; text: string };
// `weak`: a concrete trait speaks against it, not just a low base rate.
export type Fit = { score: number; hints: FitHint[]; weak: boolean };

// Below this much history a score is noise.
const MIN_HISTORY = 6;
// A trait needs this much evidence of its own before it moves the score.
const MIN_TRAIT_EVIDENCE = 2;
// ...and this many reviewed prospects before it is named as a reason.
const MIN_HINT_EVIDENCE = 3;
// A value most prospects share ("has a phone") describes the average, not
// this prospect, so it is never named as a reason.
const MAX_HINT_SHARE = 0.7;
// A dismissal without a reason doesn't say what was wrong, so it blames
// every trait but only half as hard.
const UNEXPLAINED_WEIGHT = 0.5;
// Prior strength: how many "average" observations a trait starts with.
const PRIOR_WEIGHT = 3;
const MAX_SHIFT = 2.5;

const ALL_TRAITS: Trait[] = ["cat", "city", "web", "reach", "search"];

const BLAMES: Record<DismissReason, Trait[]> = {
  has_website: ["web"],
  wrong_sector: ["cat"],
  wrong_area: ["city"],
  no_contact: ["reach"],
  too_big: ALL_TRAITS,
  too_small: ALL_TRAITS,
  other: ALL_TRAITS,
  // About this one business, not about a pattern.
  closed: [],
  known: [],
  auto_filtered: [],
};

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

function traitsOf(p: ScorableProspect): Partial<Record<Trait, string>> {
  const t: Partial<Record<Trait, string>> = {
    web: p.website ? "yes" : "no",
    reach: p.phone || p.email ? "yes" : "no",
  };
  const cat = norm(p.category);
  if (cat) t.cat = cat;
  const city = norm(p.city) || norm(p.postalCode);
  if (city) t.city = city;
  if (p.searchId) t.search = p.searchId;
  return t;
}

const key = (trait: Trait, value: string) => `${trait}:${value}`;

function isReason(r: string | null): r is DismissReason {
  return r !== null && r in BLAMES;
}

// How much one reviewed prospect counts, and whether as a hit or a miss.
function outcome(r: ReviewedProspect): { hit: boolean; weight: number; blames: Trait[] } {
  if (r.status === "added") {
    if (r.leadStatus === "customer") return { hit: true, weight: 2, blames: ALL_TRAITS };
    if (r.leadStatus === "qualified") return { hit: true, weight: 1.5, blames: ALL_TRAITS };
    if (r.leadStatus === "unqualified") return { hit: false, weight: 1, blames: ALL_TRAITS };
    return { hit: true, weight: 1, blames: ALL_TRAITS };
  }
  if (isReason(r.dismissReason)) {
    return { hit: false, weight: 1, blames: BLAMES[r.dismissReason] };
  }
  return { hit: false, weight: UNEXPLAINED_WEIGHT, blames: ALL_TRAITS };
}

export type ProspectModel = ReturnType<typeof buildModel>;

export function buildModel(history: ReviewedProspect[]) {
  const stats = new Map<string, Stat>();
  // Per trait, all evidence that could have counted against it. A trait
  // value is compared with this, not with the global rate: dismissals
  // only blame some traits, so the others would otherwise look perfect.
  const traitTotals = Object.fromEntries(
    ALL_TRAITS.map((t) => [t, { hits: 0, misses: 0, count: 0 }]),
  ) as Record<Trait, { hits: number; misses: number; count: number }>;
  let reviewed = 0;

  for (const r of history) {
    const o = outcome(r);
    if (o.blames.length === 0) continue;
    reviewed++;

    const traits = traitsOf(r);
    for (const trait of o.blames) {
      const value = traits[trait];
      if (!value) continue;
      if (o.hit) traitTotals[trait].hits += o.weight;
      else traitTotals[trait].misses += o.weight;
      traitTotals[trait].count++;
      const k = key(trait, value);
      const s = stats.get(k) ?? { hits: 0, misses: 0, added: 0, skipped: 0, reasons: {} };
      if (o.hit) {
        s.hits += o.weight;
        s.added++;
      } else {
        s.misses += o.weight;
        s.skipped++;
        if (isReason(r.dismissReason)) {
          s.reasons[r.dismissReason] = (s.reasons[r.dismissReason] ?? 0) + 1;
        }
      }
      stats.set(k, s);
    }
  }

  const traitBase = Object.fromEntries(
    ALL_TRAITS.map((t) => {
      const { hits: h, misses: m } = traitTotals[t];
      return [t, (h + 1) / (h + m + 2)];
    }),
  ) as Record<Trait, number>;

  return {
    stats,
    traitBase,
    traitCounts: Object.fromEntries(
      ALL_TRAITS.map((t) => [t, traitTotals[t].count]),
    ) as Record<Trait, number>,
    reviewed,
    ready: reviewed >= MIN_HISTORY,
  };
}

const logit = (p: number) => Math.log(p / (1 - p));
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function describeTrait(
  trait: Trait,
  value: string,
  original: ScorableProspect,
  searchNames: Map<string, string>,
) {
  switch (trait) {
    case "cat":
      return `“${original.category?.trim() ?? value}”`;
    case "city":
      return `in ${original.city?.trim() || original.postalCode || value}`;
    case "web":
      return value === "yes" ? "with a website" : "without a website";
    case "reach":
      return value === "yes" ? "with phone or email" : "without phone or email";
    case "search":
      return `from “${searchNames.get(value) ?? "this search"}”`;
  }
}

/**
 * Scores a prospect 0–100 (likelihood you'd want it) with the few traits
 * that moved the score most, in plain words. Null until there is enough
 * history to say anything.
 */
export function scoreProspect(
  model: ProspectModel,
  p: ScorableProspect,
  searchNames: Map<string, string>,
  reasonLabels: Record<DismissReason, string>,
): Fit | null {
  if (!model.ready) return null;
  // Chance per trait that this value works out; the base when unseen.
  const rates: number[] = [];
  const shifts: { shift: number; hint: FitHint }[] = [];

  for (const [trait, value] of Object.entries(traitsOf(p)) as [Trait, string][]) {
    const traitBase = model.traitBase[trait];
    const s = model.stats.get(key(trait, value));
    const n = s ? s.hits + s.misses : 0;
    if (!s || n < MIN_TRAIT_EVIDENCE) {
      rates.push(traitBase);
      continue;
    }
    const rate = (s.hits + PRIOR_WEIGHT * traitBase) / (n + PRIOR_WEIGHT);
    rates.push(rate);
    const shift = clamp(logit(rate) - logit(traitBase), -MAX_SHIFT, MAX_SHIFT);

    const seen = s.added + s.skipped;
    const share = seen / Math.max(1, model.traitCounts[trait]);
    if (seen < MIN_HINT_EVIDENCE || share > MAX_HINT_SHARE) continue;

    const label = describeTrait(trait, value, p, searchNames);
    const positive = shift > 0;
    const topReason = Object.entries(s.reasons).sort((a, b) => b[1] - a[1])[0];
    const text = positive
      ? `Added ${s.added} of ${seen} ${label}`
      : `Skipped ${s.skipped} of ${seen} ${label}` +
        (topReason ? ` (mostly: ${reasonLabels[topReason[0] as DismissReason].toLowerCase()})` : "");
    shifts.push({ shift, hint: { positive, text } });
  }

  const telling = shifts.filter((s) => Math.abs(s.shift) >= 0.4);
  const hints = telling
    // What holds a prospect back matters most, so it goes first.
    .sort((a, b) => Number(a.shift > 0) - Number(b.shift > 0) || Math.abs(b.shift) - Math.abs(a.shift))
    .slice(0, 2)
    .map((s) => s.hint);

  // One trait you always reject (wrong sector, has a website) should sink
  // the prospect however good the rest looks, so the worst trait leads.
  const worst = Math.min(...rates);
  const mean = rates.reduce((sum, r) => sum + r, 0) / rates.length;
  return {
    score: Math.round((0.7 * worst + 0.3 * mean) * 100),
    hints,
    weak: telling.some((s) => s.shift <= -0.7),
  };
}

export type SearchLearning = {
  searchId: string;
  added: number;
  dismissed: number;
  reasons: Partial<Record<DismissReason, number>>;
};

export type Suggestion = { searchId: string | null; text: string };

/**
 * Plain-language advice from the review history: searches that keep
 * turning up businesses with a website, sectors you always skip, places
 * outside your area.
 */
export function suggestImprovements(
  history: ReviewedProspect[],
  searches: { id: string; name: string; source: string; config: Record<string, unknown> }[],
): { perSearch: SearchLearning[]; suggestions: Suggestion[] } {
  const bySearch = new Map<string, SearchLearning>();
  const catMisses = new Map<string, { label: string; misses: number; hits: number }>();
  const areaMisses = new Map<string, { label: string; misses: number; hits: number }>();

  for (const r of history) {
    if (r.searchId) {
      const s = bySearch.get(r.searchId) ?? {
        searchId: r.searchId,
        added: 0,
        dismissed: 0,
        reasons: {},
      };
      if (r.status === "added") s.added++;
      else {
        s.dismissed++;
        if (isReason(r.dismissReason)) {
          s.reasons[r.dismissReason] = (s.reasons[r.dismissReason] ?? 0) + 1;
        }
      }
      bySearch.set(r.searchId, s);
    }

    const cat = norm(r.category);
    if (cat) {
      const c = catMisses.get(cat) ?? { label: r.category!.trim(), misses: 0, hits: 0 };
      if (r.status === "added") c.hits++;
      else if (r.dismissReason === "wrong_sector") c.misses++;
      catMisses.set(cat, c);
    }
    const area = norm(r.city) || norm(r.postalCode);
    if (area) {
      const a = areaMisses.get(area) ?? {
        label: r.city?.trim() || r.postalCode || area,
        misses: 0,
        hits: 0,
      };
      if (r.status === "added") a.hits++;
      else if (r.dismissReason === "wrong_area") a.misses++;
      areaMisses.set(area, a);
    }
  }

  const suggestions: Suggestion[] = [];
  for (const search of searches) {
    const s = bySearch.get(search.id);
    if (!s) continue;
    const withSite = s.reasons.has_website ?? 0;
    if (
      search.source === "google_places" &&
      !search.config.onlyWithoutWebsite &&
      withSite >= 3 &&
      withSite / Math.max(1, s.dismissed) >= 0.4
    ) {
      suggestions.push({
        searchId: search.id,
        text: `“${search.name}”: ${withSite} skipped because they already have a good website — turn on “Only businesses without a website”.`,
      });
    }
    const reviewed = s.added + s.dismissed;
    if (reviewed >= 10 && s.added / reviewed < 0.1) {
      suggestions.push({
        searchId: search.id,
        text: `“${search.name}”: only ${s.added} of ${reviewed} prospects were worth adding — consider narrowing or pausing it.`,
      });
    }
  }

  const skippedSectors = [...catMisses.values()]
    .filter((c) => c.misses >= 2 && c.hits === 0)
    .sort((a, b) => b.misses - a.misses)
    .slice(0, 5);
  if (skippedSectors.length) {
    suggestions.push({
      searchId: null,
      text: `Always skipped as wrong sector: ${skippedSectors
        .map((c) => `${c.label} (${c.misses}×)`)
        .join(", ")}. These now rank at the bottom.`,
    });
  }
  const skippedAreas = [...areaMisses.values()]
    .filter((a) => a.misses >= 2 && a.hits === 0)
    .sort((a, b) => b.misses - a.misses)
    .slice(0, 5);
  if (skippedAreas.length) {
    suggestions.push({
      searchId: null,
      text: `Outside your area: ${skippedAreas
        .map((a) => `${a.label} (${a.misses}×)`)
        .join(", ")}. Tighten the place in your searches to save API calls.`,
    });
  }

  return { perSearch: [...bySearch.values()], suggestions };
}
