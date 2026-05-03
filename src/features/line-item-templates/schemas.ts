import { z } from "zod";
import { parseAmountToCents } from "@/lib/format";

const decimalQty = z
  .string()
  .refine((v) => {
    const t = v.trim();
    if (t === "") return false;
    const n = Number(t.replace(",", "."));
    return Number.isFinite(n) && n > 0 && n <= 1_000_000;
  }, "Use a positive number");

const ratePct = z.string().refine((v) => {
  const t = v.trim();
  if (t === "") return false;
  const n = Number(t.replace(",", "."));
  return Number.isFinite(n) && n >= 0 && n <= 100;
}, "0–100");

export const templateFormSchema = z.object({
  name: z.string().trim().min(1, "Required").max(100),
  description: z.string().trim().min(1, "Required").max(500),
  defaultQuantity: decimalQty,
  defaultUnitPrice: z.string().refine(
    (v) => parseAmountToCents(v) !== null,
    "Use format: 1234 or 1234.56",
  ),
  defaultVatRate: ratePct,
});

export type TemplateFormValues = z.output<typeof templateFormSchema>;

export const updateTemplateSchema = templateFormSchema.extend({
  id: z.uuid(),
});

export const idSchema = z.object({ id: z.uuid() });
