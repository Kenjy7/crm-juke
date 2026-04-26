import { z } from "zod";
import { parseAmountToCents } from "@/lib/format";

export const QUOTE_STATUSES = [
  "draft",
  "sent",
  "accepted",
  "rejected",
  "expired",
] as const;

export const quoteStatusEnum = z.enum(QUOTE_STATUSES);
export type QuoteStatus = z.infer<typeof quoteStatusEnum>;

export const QUOTE_CURRENCIES = [
  "EUR",
  "USD",
  "GBP",
  "CHF",
  "DKK",
  "SEK",
  "NOK",
] as const;
export const quoteCurrencyEnum = z.enum(QUOTE_CURRENCIES);
export type QuoteCurrency = z.infer<typeof quoteCurrencyEnum>;

const optionalUuid = z
  .string()
  .refine(
    (v) => v === "" || z.uuid().safeParse(v).success,
    "Invalid",
  );

const dateString = z
  .string()
  .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v), "Invalid date");

const optionalDateString = z
  .string()
  .refine(
    (v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v),
    "Invalid date",
  );

const decimalString = (max: number, msg = "Invalid number") =>
  z.string().refine((v) => {
    const t = v.trim();
    if (t === "") return false;
    const n = Number(t.replace(",", "."));
    return Number.isFinite(n) && n >= 0 && n <= max;
  }, msg);

export const quoteLineSchema = z.object({
  description: z.string().trim().min(1, "Required").max(500),
  quantity: decimalString(1_000_000, "Use a positive number"),
  unitPrice: z.string().refine(
    (v) => parseAmountToCents(v) !== null,
    "Use format: 1234 or 1234.56",
  ),
  vatRate: decimalString(100, "0–100"),
});

export type QuoteLineValues = z.output<typeof quoteLineSchema>;

export const quoteFormSchema = z.object({
  title: z.string().trim().max(200),
  status: quoteStatusEnum,
  currency: quoteCurrencyEnum,
  issueDate: dateString,
  validUntil: optionalDateString,
  companyId: optionalUuid,
  contactId: optionalUuid,
  dealId: optionalUuid,
  notes: z.string().trim().max(5000),
  lines: z.array(quoteLineSchema).min(1, "Add at least one line"),
});

export type QuoteFormValues = z.output<typeof quoteFormSchema>;

export const updateQuoteSchema = quoteFormSchema.extend({
  id: z.uuid(),
});

export const updateQuoteStatusSchema = z.object({
  id: z.uuid(),
  status: quoteStatusEnum,
});

export const idSchema = z.object({ id: z.uuid() });
