import { z } from "zod";

export const CALENDAR_COLORS = [
  "blue",
  "violet",
  "emerald",
  "amber",
  "rose",
  "cyan",
  "fuchsia",
  "zinc",
] as const;

export const calendarColorEnum = z.enum(CALENDAR_COLORS);
export type CalendarColor = z.infer<typeof calendarColorEnum>;

const icsUrlSchema = z
  .string()
  .trim()
  .min(10, "Required")
  .max(2048, "URL too long")
  .refine(
    (v) => /^(https?:\/\/|webcal:\/\/)/i.test(v),
    "Must start with https:// or webcal://",
  );

export const createCalendarSchema = z.object({
  name: z.string().trim().min(1, "Required").max(80),
  icsUrl: icsUrlSchema,
  color: calendarColorEnum,
});

export const updateCalendarSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(1, "Required").max(80),
  icsUrl: icsUrlSchema,
  color: calendarColorEnum,
  enabled: z.boolean(),
});

export const idSchema = z.object({ id: z.uuid() });

export type CreateCalendarValues = z.output<typeof createCalendarSchema>;
export type UpdateCalendarValues = z.output<typeof updateCalendarSchema>;
