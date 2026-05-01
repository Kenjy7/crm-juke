import { z } from "zod";

export const SAVED_VIEW_ENTITIES = [
  "deal",
  "contact",
  "company",
  "quote",
  "invoice",
  "task",
] as const;

export const savedViewEntityEnum = z.enum(SAVED_VIEW_ENTITIES);
export type SavedViewEntity = z.infer<typeof savedViewEntityEnum>;

export const createSavedViewSchema = z.object({
  entity: savedViewEntityEnum,
  name: z.string().trim().min(1, "Required").max(60),
  queryString: z.string().max(500),
});

export const idSchema = z.object({ id: z.uuid() });
