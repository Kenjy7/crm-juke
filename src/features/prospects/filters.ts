// Businesses that are never a prospect for Juke, whatever the search:
// holdings, one-person management companies, property vehicles, public
// bodies. They have no customers, staff or processes to automate.
//
// Pure, so the KBO source, the store step and the cleanup of prospects
// already found all apply the same rules.

// NACE prefixes of the main activity.
export const EXCLUDED_NACE = [
  "6420", // holdings
  "6430", // trusts and funds
  "7010", // head offices: mostly a manager's own company
  "6810", // buying and selling own real estate
  "6820", // renting out own real estate
  "84", // public administration
] as const;

// The same activities by their KBO wording, for prospects stored before
// their codes were kept.
const EXCLUDED_CATEGORY =
  /holding|hoofdkantoren|handel in eigen onroerend goed|verhuur en exploitatie van eigen|lokaal bestuur|openbaar bestuur|algemeen overheidsbestuur/i;

// Names that give a management or investment vehicle away.
const EXCLUDED_NAME =
  /\b(holding|management|patrimonium|invest(ments?)?|participaties?|private\s+equity|family\s+office)\b/i;

export function isExcludedNace(code: string) {
  return EXCLUDED_NACE.some((prefix) => code.startsWith(prefix));
}

/** Why a business is no prospect, or null when it may be one. */
export function exclusionReason(p: {
  name: string;
  category: string | null;
  mainNace?: string[];
}): string | null {
  if (p.mainNace?.some(isExcludedNace)) return "activity";
  if (p.category && EXCLUDED_CATEGORY.test(p.category)) return "activity";
  if (EXCLUDED_NAME.test(p.name)) return "name";
  return null;
}
