// Sorting an incoming answer: the shape the AI must answer in, and what
// each category means for the sequence. Pure: classify.ts gathers and
// executes, this decides. No server-only import, so the tests can load it.

import { z } from "zod";
import { addWorkdays, brusselsParts, isWorkday } from "./calendar";

export const REPLY_CATEGORIES = [
  "interesse",
  "vraag",
  "later",
  "doorverwezen",
  "niet_geinteresseerd",
  "afmelden",
  "afwezig",
  "bounce",
  "onduidelijk",
] as const;
export type ReplyCategory = (typeof REPLY_CATEGORIES)[number];

// Below this the AI's pick doesn't count: treat the answer as "onduidelijk"
// and let a human look at it.
export const MIN_CONFIDENCE = 0.7;

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => !Number.isNaN(Date.parse(`${s}T12:00:00Z`)))
  .nullish()
  .catch(null);

// Field names are Dutch because the prompt (from the spec) dictates them.
export const classificationSchema = z.object({
  categorie: z.enum(REPLY_CATEGORIES),
  zekerheid: z.coerce.number().min(0).max(1).catch(0),
  samenvatting: z.string().trim().max(500).catch(""),
  terugkeerdatum: isoDate,
  opnieuw_contacteren_op: isoDate,
  nieuwe_contactpersoon: z
    .object({
      naam: z.string().trim().max(120).nullish().catch(null),
      email: z.string().trim().max(200).nullish().catch(null),
      functie: z.string().trim().max(120).nullish().catch(null),
    })
    .nullish()
    .catch(null),
  voorgesteld_antwoord: z.string().trim().max(5_000).nullish().catch(null),
});
export type Classification = z.output<typeof classificationSchema>;

/** Strict on the category, forgiving on the rest. Null when unusable. */
export function parseClassification(raw: string): Classification | null {
  try {
    // Models sometimes wrap JSON in a code fence.
    const text = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
    return classificationSchema.parse(JSON.parse(text));
  } catch {
    return null;
  }
}

export const UNCLEAR: Classification = {
  categorie: "onduidelijk",
  zekerheid: 0,
  samenvatting: "",
  terugkeerdatum: null,
  opnieuw_contacteren_op: null,
  nieuwe_contactpersoon: null,
  voorgesteld_antwoord: null,
};

/** The category that counts, after the confidence threshold. */
export function effectiveCategory(c: Classification): ReplyCategory {
  return c.zekerheid < MIN_CONFIDENCE ? "onduidelijk" : c.categorie;
}

const atNoonBrussels = (iso: string) => new Date(`${iso}T12:00:00+01:00`);

/** The same instant, or the first one on a workday: no tasks due on Sunday. */
function onWorkday(d: Date) {
  let out = d;
  while (!isWorkday(brusselsParts(out))) out = new Date(out.getTime() + 24 * 60 * 60 * 1000);
  return out;
}

/** "later": the moment to get back to them — their date, or in 3 months. */
export function recontactDate(c: Classification, now: Date) {
  const named = c.opnieuw_contacteren_op ?? c.terugkeerdatum;
  if (named) {
    const d = atNoonBrussels(named);
    if (d > now) return onWorkday(d);
  }
  const d = new Date(now);
  d.setUTCMonth(d.getUTCMonth() + 3);
  return onWorkday(d);
}

/**
 * "afwezig": when the sequence picks up again — one workday after they're
 * back, or in 7 days without a date.
 */
export function resumeDate(c: Classification, now: Date) {
  if (c.terugkeerdatum) {
    const back = atNoonBrussels(c.terugkeerdatum);
    if (back > now) return addWorkdays(back, 1);
  }
  return onWorkday(new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000));
}

/** One line for a task or notification: "interesse · 0.9 · wil een gesprek". */
export function classificationNote(c: Classification) {
  return [c.categorie, c.zekerheid.toFixed(2), c.samenvatting].filter(Boolean).join(" · ");
}
