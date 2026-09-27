import { z } from "zod";

const importRow = z.record(z.string(), z.string());

export const companyImportSchema = z.object({
  rows: z.array(importRow).min(1).max(2000),
});

export const contactImportSchema = z.object({
  rows: z.array(importRow).min(1).max(2000),
  // Import as leads: rows land on /leads, and an email that already exists
  // in the workspace updates that contact instead of creating a duplicate.
  asLeads: z.boolean().optional(),
});

export type ImportRow = z.infer<typeof importRow>;

export type ImportResult = {
  inserted: number;
  // Existing contacts (matched on email) put on the leads board.
  updated?: number;
  skipped: number;
  errors: { row: number; reason: string }[];
};
