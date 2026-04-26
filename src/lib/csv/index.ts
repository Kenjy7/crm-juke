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

export function csvField(value: CsvValue): string {
  if (value === null || value === undefined) return "";
  if (value instanceof Date) return value.toISOString();
  const s =
    typeof value === "bigint" ? value.toString() : String(value);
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
