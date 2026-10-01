// Tiny CSV helpers — RFC 4180-ish: quote when needed, escape quotes by doubling.
// Numbers and bigints stringify cleanly; null/undefined become empty strings.

export type CsvValue =
  | string
  | number
  | bigint
  | boolean
  | Date
  | null
  | undefined;

const NEEDS_QUOTING = /[",\r\n]/;
// Spreadsheet apps evaluate cells starting with these as formulas
// (=HYPERLINK exfiltration, DDE). Lead-form and inbound-mail data is
// attacker-controlled, so neutralise with a leading apostrophe.
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function csvField(value: CsvValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  const raw =
    typeof value === "bigint" ? value.toString() : String(value);
  const s =
    typeof value === "string" && FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  if (NEEDS_QUOTING.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function csvRow(values: CsvValue[]): string {
  return values.map(csvField).join(",");
}

export function csvFromRows<T extends Record<string, CsvValue>>(
  rows: T[],
  columns: { key: keyof T; header: string }[],
): string {
  const lines: string[] = [];
  lines.push(csvRow(columns.map((c) => c.header)));
  for (const row of rows) {
    lines.push(csvRow(columns.map((c) => row[c.key])));
  }
  // Prefix BOM so Excel detects UTF-8 correctly.
  return "﻿" + lines.join("\r\n");
}

export function csvResponse(body: string, filenameWithoutExt: string): Response {
  const today = new Date().toISOString().slice(0, 10);
  return new Response(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filenameWithoutExt}-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
