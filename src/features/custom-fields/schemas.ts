import { z } from "zod";

export const CUSTOM_FIELD_ENTITIES = ["company", "contact", "deal"] as const;
export const CUSTOM_FIELD_TYPES = [
  "text",
  "number",
  "date",
  "boolean",
  "select",
  "url",
] as const;

export const customFieldEntityEnum = z.enum(CUSTOM_FIELD_ENTITIES);
export const customFieldTypeEnum = z.enum(CUSTOM_FIELD_TYPES);

export type CustomFieldEntity = z.infer<typeof customFieldEntityEnum>;
export type CustomFieldType = z.infer<typeof customFieldTypeEnum>;

const keyRegex = /^[a-z][a-z0-9_]*$/;

export const createDefinitionSchema = z.object({
  entity: customFieldEntityEnum,
  key: z
    .string()
    .trim()
    .min(1, "Required")
    .max(60)
    .refine((v) => keyRegex.test(v), "lowercase letters, digits, underscores"),
  label: z.string().trim().min(1, "Required").max(100),
  type: customFieldTypeEnum,
  required: z.boolean(),
  options: z.string().trim().max(2000),
  position: z.number().int().min(0).max(1000),
});

export const updateDefinitionSchema = createDefinitionSchema.extend({
  id: z.uuid(),
});

export const idSchema = z.object({ id: z.uuid() });

export type CreateDefinitionValues = z.output<typeof createDefinitionSchema>;
export type UpdateDefinitionValues = z.output<typeof updateDefinitionSchema>;

// jsonb value validation. We accept strings/numbers/booleans/null and
// don't enforce per-definition typing here — the form layer narrows.
export const customFieldsValueSchema = z.record(
  z.string(),
  z.union([z.string(), z.number(), z.boolean(), z.null()]),
);

export function parseSelectOptions(raw: string): string[] {
  return raw
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}
