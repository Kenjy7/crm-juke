import { z } from "zod";
import { safeHttpUrl } from "@/lib/safe-url";

export const LEAD_FORM_FIELDS = [
  "first_name",
  "last_name",
  "email",
  "phone",
  "company_name",
  "vat_number",
  "website",
  "country",
  "city",
  "message",
  "source",
] as const;

export type LeadFormField = (typeof LEAD_FORM_FIELDS)[number];

export const FIELD_LABELS: Record<LeadFormField, string> = {
  first_name: "First name",
  last_name: "Last name",
  email: "Email",
  phone: "Phone",
  company_name: "Company name",
  vat_number: "VAT number",
  website: "Website",
  country: "Country (2-letter code)",
  city: "City",
  message: "Message",
  source: "Lead source",
};

const fieldEntrySchema = z.object({
  key: z.enum(LEAD_FORM_FIELDS),
  label: z.string().trim().min(1).max(60),
  required: z.boolean(),
});

const slugRegex = /^[a-z0-9][a-z0-9-]{2,60}$/;

export const leadFormSchema = z.object({
  name: z.string().trim().min(1, "Required").max(100),
  slug: z
    .string()
    .trim()
    .min(3)
    .max(60)
    .refine((v) => slugRegex.test(v), "Lowercase, digits, hyphens only"),
  description: z.string().trim().max(500),
  successMessage: z.string().trim().min(1).max(500),
  redirectUrl: z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === "" || safeHttpUrl(v) !== null, "Must be an http(s) URL"),
  fields: z.array(fieldEntrySchema).min(1, "Add at least one field"),
  createDeal: z.boolean(),
  enabled: z.boolean(),
});

export type LeadFormValues = z.output<typeof leadFormSchema>;

export const updateLeadFormSchema = leadFormSchema.extend({
  id: z.uuid(),
});

export const idSchema = z.object({ id: z.uuid() });

// Default field set when a user clicks "New form".
export const DEFAULT_FIELDS = [
  { key: "first_name" as const, label: "First name", required: true },
  { key: "last_name" as const, label: "Last name", required: false },
  { key: "email" as const, label: "Email", required: true },
  { key: "company_name" as const, label: "Company", required: false },
  { key: "message" as const, label: "Message", required: false },
];
