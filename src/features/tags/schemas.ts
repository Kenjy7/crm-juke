import { z } from "zod";
import { TAG_COLORS } from "./colors";

export const TAG_ENTITIES = [
  "company",
  "contact",
  "deal",
  "quote",
  "invoice",
] as const;
export type TagEntity = (typeof TAG_ENTITIES)[number];

export const tagEntityEnum = z.enum(TAG_ENTITIES);
export const tagColorEnum = z.enum(TAG_COLORS);

export const tagFormSchema = z.object({
  name: z.string().trim().min(1, "Required").max(40),
  color: tagColorEnum,
});

export type TagFormValues = z.output<typeof tagFormSchema>;

export const updateTagSchema = tagFormSchema.extend({
  id: z.uuid(),
});

export const idSchema = z.object({ id: z.uuid() });

export const setTagsSchema = z.object({
  entity: tagEntityEnum,
  entityId: z.uuid(),
  tagIds: z.array(z.uuid()),
});
