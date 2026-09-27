import { z } from "zod";

export const NOTE_RELATED_TYPES = ["contact", "company", "deal"] as const;
export type NoteRelatedType = (typeof NOTE_RELATED_TYPES)[number];

// A note is either an internal remark or a logged contact moment.
export const NOTE_KINDS = [
  "note",
  "call",
  "whatsapp",
  "sms",
  "meeting",
] as const;
export type NoteKind = (typeof NOTE_KINDS)[number];

export const NOTE_KIND_LABELS: Record<NoteKind, string> = {
  note: "Note",
  call: "Call",
  whatsapp: "WhatsApp",
  sms: "SMS",
  meeting: "Meeting",
};

export const INTERACTION_DIRECTIONS = ["inbound", "outbound"] as const;
export type InteractionDirection = (typeof INTERACTION_DIRECTIONS)[number];

// Only calls and messages have a direction; a note or meeting report doesn't.
export const KINDS_WITH_DIRECTION: NoteKind[] = ["call", "whatsapp", "sms"];
export const KINDS_WITH_DURATION: NoteKind[] = ["call", "meeting"];

const interactionFields = {
  kind: z.enum(NOTE_KINDS).default("note"),
  direction: z.enum(INTERACTION_DIRECTIONS).nullish(),
  // Datetime-local inputs send "2026-09-20T14:30" — no timezone, no seconds.
  occurredAt: z.coerce.date().optional(),
  durationMinutes: z.coerce
    .number()
    .int()
    .min(0)
    .max(24 * 60)
    .nullish(),
};

export const createNoteSchema = z.object({
  content: z.string().trim().min(1, "Required").max(5000),
  relatedType: z.enum(NOTE_RELATED_TYPES),
  relatedId: z.uuid(),
  ...interactionFields,
});

export const updateNoteSchema = z.object({
  id: z.uuid(),
  content: z.string().trim().min(1, "Required").max(5000),
  ...interactionFields,
});

export const idSchema = z.object({ id: z.uuid() });

export type CreateNoteValues = z.output<typeof createNoteSchema>;
