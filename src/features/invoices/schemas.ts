import { z } from "zod";
import { parseAmountToCents } from "@/lib/format";

export const INVOICE_STATUSES = [
  "draft",
  "sent",
  "paid",
  "overdue",
  "cancelled",
] as const;

export const invoiceStatusEnum = z.enum(INVOICE_STATUSES);
export type InvoiceStatus = z.infer<typeof invoiceStatusEnum>;

export const INVOICE_CURRENCIES = [
  "EUR",
  "USD",
  "GBP",
  "CHF",
  "DKK",
  "SEK",
  "NOK",
] as const;
export const invoiceCurrencyEnum = z.enum(INVOICE_CURRENCIES);
export type InvoiceCurrency = z.infer<typeof invoiceCurrencyEnum>;

const optionalUuid = z
  .string()
  .refine(
    (v) => v === "" || z.uuid().safeParse(v).success,
    "Invalid",
  );

const dateString = z
  .string()
  .refine((v) => /^\d{4}-\d{2}-\d{2}$/.test(v), "Invalid date");

const decimalString = (max: number, msg = "Invalid number") =>
  z.string().refine((v) => {
    const t = v.trim();
    if (t === "") return false;
    const n = Number(t.replace(",", "."));
    return Number.isFinite(n) && n >= 0 && n <= max;
  }, msg);

export const invoiceLineSchema = z.object({
  description: z.string().trim().min(1, "Required").max(500),
  quantity: decimalString(1_000_000, "Use a positive number"),
  unitPrice: z.string().refine(
    (v) => parseAmountToCents(v) !== null,
    "Use format: 1234 or 1234.56",
  ),
  vatRate: decimalString(100, "0–100"),
});

export type InvoiceLineValues = z.output<typeof invoiceLineSchema>;

export const invoiceFormSchema = z.object({
  title: z.string().trim().max(200),
  status: invoiceStatusEnum,
  currency: invoiceCurrencyEnum,
  issueDate: dateString,
  dueDate: dateString,
  paymentTerms: z.string().trim().max(200),
  companyId: optionalUuid,
  contactId: optionalUuid,
  dealId: optionalUuid,
  quoteId: optionalUuid,
  notes: z.string().trim().max(5000),
  lines: z.array(invoiceLineSchema).min(1, "Add at least one line"),
});

export type InvoiceFormValues = z.output<typeof invoiceFormSchema>;

export const updateInvoiceSchema = invoiceFormSchema.extend({
  id: z.uuid(),
});

export const updateInvoiceStatusSchema = z.object({
  id: z.uuid(),
  status: invoiceStatusEnum,
});

export const fromQuoteSchema = z.object({
  quoteId: z.uuid(),
  dueDate: dateString,
  paymentTerms: z.string().trim().max(200),
});

export const idSchema = z.object({ id: z.uuid() });
