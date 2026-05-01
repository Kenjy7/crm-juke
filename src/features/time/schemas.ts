import { z } from "zod";
import { parseAmountToCents } from "@/lib/format";

const dateString = z
  .string()
  .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v), "Invalid date");

// Accept "1.5", "1,5", "1:30", "90" (minutes), or "0:45" forms.
function parseHoursToMinutes(input: string): number | null {
  const s = input.trim().replace(",", ".");
  if (s === "") return null;

  if (/^\d{1,3}:[0-5]?\d$/.test(s)) {
    const [h, m] = s.split(":");
    return Number(h) * 60 + Number(m);
  }

  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  // Treat as hours (e.g. 1.5 = 90 min). Cap at 24h per entry.
  if (n > 24) return null;
  return Math.round(n * 60);
}

export { parseHoursToMinutes };

export const timeEntryFormSchema = z.object({
  dealId: z.uuid(),
  date: dateString,
  hours: z.string().refine(
    (v) => parseHoursToMinutes(v) !== null && parseHoursToMinutes(v)! > 0,
    "Use e.g. 1.5 or 1:30",
  ),
  description: z.string().trim().min(1, "Required").max(500),
  hourlyRate: z.string().refine(
    (v) => v.trim() === "" || parseAmountToCents(v) !== null,
    "Use format: 75 or 75.00",
  ),
});

export type TimeEntryFormValues = z.output<typeof timeEntryFormSchema>;

export const updateTimeEntrySchema = timeEntryFormSchema.extend({
  id: z.uuid(),
});

export const idSchema = z.object({ id: z.uuid() });
