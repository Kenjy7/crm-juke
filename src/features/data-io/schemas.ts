import { z } from "zod";

const importRow = z.record(z.string(), z.string());

export const companyImportSchema = z.object({
  rows: z.array(importRow).min(1).max(2000),
});

export const contactImportSchema = z.object({
  rows: z.array(importRow).min(1).max(2000),
});

export type ImportRow = z.infer<typeof importRow>;

export type ImportResult = {
  inserted: number;
  skipped: number;
  errors: { row: number; reason: string }[];
};
