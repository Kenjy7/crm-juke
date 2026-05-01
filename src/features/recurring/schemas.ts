import { z } from "zod";
import { invoiceLineSchema } from "@/features/invoices/schemas";

export const SUBSCRIPTION_INTERVALS = [
  "weekly",
  "monthly",
  "quarterly",
  "yearly",
] as const;
export const SUBSCRIPTION_STATUSES = ["active", "paused", "ended"] as const;

export const subscriptionIntervalEnum = z.enum(SUBSCRIPTION_INTERVALS);
export type SubscriptionInterval = z.infer<typeof subscriptionIntervalEnum>;
export const subscriptionStatusEnum = z.enum(SUBSCRIPTION_STATUSES);
export type SubscriptionStatus = z.infer<typeof subscriptionStatusEnum>;

const optionalUuid = z
  .string()
  .refine(
    (v) => v === "" || z.uuid().safeParse(v).success,
    "Invalid",
  );

const dateString = z
  .string()
  .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v), "Invalid date");

const optionalDate = z
  .string()
  .refine(
    (v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v),
    "Invalid date",
  );

export const RECURRING_CURRENCIES = [
  "EUR",
  "USD",
  "GBP",
  "CHF",
  "DKK",
  "SEK",
  "NOK",
] as const;
export const recurringCurrencyEnum = z.enum(RECURRING_CURRENCIES);
export type RecurringCurrency = z.infer<typeof recurringCurrencyEnum>;

export const recurringFormSchema = z.object({
  title: z.string().trim().max(200),
  status: subscriptionStatusEnum,
  interval: subscriptionIntervalEnum,
  intervalCount: z.number().int().min(1).max(52),
  currency: recurringCurrencyEnum,
  paymentTerms: z.string().trim().max(200),
  dueDays: z.number().int().min(0).max(365),
  companyId: optionalUuid,
  contactId: optionalUuid,
  dealId: optionalUuid,
  notes: z.string().trim().max(5000),
  startDate: dateString,
  endDate: optionalDate,
  nextRunDate: dateString,
  autoSend: z.boolean(),
  lines: z.array(invoiceLineSchema).min(1, "Add at least one line"),
});

export type RecurringFormValues = z.output<typeof recurringFormSchema>;

export const updateRecurringSchema = recurringFormSchema.extend({
  id: z.uuid(),
});

export const idSchema = z.object({ id: z.uuid() });

export const setStatusSchema = z.object({
  id: z.uuid(),
  status: subscriptionStatusEnum,
});

export const runNowSchema = z.object({ id: z.uuid() });
