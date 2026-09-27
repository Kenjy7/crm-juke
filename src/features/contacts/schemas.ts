import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max);

const optionalEmail = z
  .string()
  .trim()
  .max(255)
  .refine(
    (v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    "Invalid email",
  );

const optionalCompanyId = z
  .string()
  .refine((v) => v === "" || z.uuid().safeParse(v).success, "Invalid id");

export const contactFormSchema = z.object({
  firstName: z.string().trim().min(1, "Required").max(100),
  lastName: optionalText(100),
  email: optionalEmail,
  phone: optionalText(50),
  role: optionalText(100),
  linkedinUrl: optionalText(500),
  companyId: optionalCompanyId,
  country: z.string().trim().max(2),
  city: optionalText(100),
  postalCode: optionalText(20),
  addressLine1: optionalText(200),
  addressLine2: optionalText(200),
  customFields: z.record(
    z.string(),
    z.union([z.string(), z.number(), z.boolean(), z.null()]),
  ),
});

export type ContactFormValues = z.output<typeof contactFormSchema>;

export const updateContactSchema = contactFormSchema.extend({
  id: z.uuid(),
});

export const idSchema = z.object({ id: z.uuid() });
