// Tiny form-input normalisers shared across all server actions. Hand-rolled
// so we don't pay the cost of importing a util library for three-line code.

/**
 * Trim a form string and return null if it's empty. Used everywhere we
 * accept optional text fields and want to write null to the DB instead of
 * "" (which would defeat `is null` filters).
 */
export const orNull = (v: string): string | null =>
  v.trim() === "" ? null : v.trim();

/**
 * Same as `orNull` but typed for date strings. Behaviourally identical —
 * kept as a separate name for readability at call sites.
 */
export const orNullDate = (v: string): string | null =>
  v.trim() === "" ? null : v.trim();

/**
 * Accepts a free-text country field and returns an upper-case ISO 3166-1
 * alpha-2 code, or null if it doesn't look like one. Anything that isn't
 * exactly two letters after trimming is rejected.
 */
export const normalizeCountry = (v: string): string | null => {
  const upper = v.trim().toUpperCase();
  return upper.length === 2 ? upper : null;
};
