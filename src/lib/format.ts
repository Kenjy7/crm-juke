// Currency: stored as bigint cents in DB, formatted/parsed for UI.
// Form input accepts: "1234", "1234.56", "1.234,56", or "1,234.56".

// Accepts "1234", "1234.56", or "1234,56". No thousand separators.
// Returns 0n for empty input, null for malformed input.
export function parseAmountToCents(input: string): bigint | null {
  const trimmed = input.trim();
  if (trimmed === "") return 0n;

  const normalized = trimmed.replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;

  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return null;
  return BigInt(Math.round(num * 100));
}

export function centsToInput(cents: bigint | number): string {
  const value = Number(cents) / 100;
  return value.toFixed(2);
}

export function formatCents(
  cents: bigint | number,
  currency = "EUR",
  locale = "en-IE",
): string {
  const value = Number(cents) / 100;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(value);
}

const dateFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

export const formatDate = (d: Date) => dateFormatter.format(d);

const dateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export const formatDateTime = (d: Date) => dateTimeFormatter.format(d);

export function formatDateString(s: string | null) {
  if (!s) return null;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? s : formatDate(d);
}
