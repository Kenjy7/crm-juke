import { z } from "zod";
import { parseAmountToCents } from "@/lib/format";

const optionalUuid = z
  .string()
  .refine((v) => v === "" || z.uuid().safeParse(v).success, "Invalid");

export const DEAL_STAGES = [
  "new",
  "qualified",
  "proposal",
  "won",
  "lost",
] as const;

export const dealStageEnum = z.enum(DEAL_STAGES);
export type DealStage = z.infer<typeof dealStageEnum>;

export const DEAL_CURRENCIES = [
  "EUR",
  "USD",
  "GBP",
  "CHF",
  "DKK",
  "SEK",
  "NOK",
] as const;
export const dealCurrencyEnum = z.enum(DEAL_CURRENCIES);
export type DealCurrency = z.infer<typeof dealCurrencyEnum>;

export const dealFormSchema = z.object({
  title: z.string().trim().min(1, "Required").max(200),
  value: z
    .string()
    .refine(
      (v) => parseAmountToCents(v) !== null,
      "Use format: 1234 or 1234.56",
    ),
  currency: dealCurrencyEnum,
  stage: dealStageEnum,
  contactId: optionalUuid,
  companyId: optionalUuid,
  ownerId: optionalUuid,
  expectedCloseDate: z
    .string()
    .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Invalid date"),
  customFields: z.record(
    z.string(),
    z.union([z.string(), z.number(), z.boolean(), z.null()]),
  ),
});

export type DealFormValues = z.output<typeof dealFormSchema>;

export const updateDealSchema = dealFormSchema.extend({
  id: z.uuid(),
});

export const updateDealStageSchema = z.object({
  id: z.uuid(),
  stage: dealStageEnum,
  // Optional reason + note when closing a deal (won/lost).
  closeReason: z.string().trim().max(120).optional(),
  closeNote: z.string().trim().max(2000).optional(),
});

export const WIN_REASONS = [
  "Best price",
  "Best fit",
  "Existing relationship",
  "Faster timeline",
  "Strong proposal",
  "Other",
] as const;

export const LOSS_REASONS = [
  "Price too high",
  "Lost to competitor",
  "No budget",
  "Bad timing",
  "No decision",
  "Lost contact",
  "Other",
] as const;

export const idSchema = z.object({ id: z.uuid() });

export const bulkIdsSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(500),
});

export const bulkUpdateStageSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(500),
  stage: dealStageEnum,
});
