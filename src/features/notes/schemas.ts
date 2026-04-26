import { z } from "zod";

export const NOTE_RELATED_TYPES = ["contact", "company", "deal"] as const;
export type NoteRelatedType = (typeof NOTE_RELATED_TYPES)[number];

export const createNoteSchema = z.object({
  content: z.string().trim().min(1, "Required").max(5000),
  relatedType: z.enum(NOTE_RELATED_TYPES),
  relatedId: z.uuid(),
});

export const updateNoteSchema = z.object({
  id: z.uuid(),
  content: z.string().trim().min(1, "Required").max(5000),
});

export const idSchema = z.object({ id: z.uuid() });

export type CreateNoteValues = z.output<typeof createNoteSchema>;
