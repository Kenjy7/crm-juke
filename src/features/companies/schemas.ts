import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max);

export const companyFormSchema = z.object({
  name: z.string().trim().min(1, "Required").max(200),
  website: optionalText(500),
  email: z.union([z.literal(""), z.email("Invalid email")]),
  phone: optionalText(50),
  industry: optionalText(100),
  vatNumber: optionalText(50),
  country: z.string().trim().max(2),
  city: optionalText(100),
  postalCode: optionalText(20),
  addressLine1: optionalText(200),
  addressLine2: optionalText(200),
  notes: z.string().trim().max(2000),
  customFields: z.record(
    z.string(),
    z.union([z.string(), z.number(), z.boolean(), z.null()]),
  ),
});

export type CompanyFormValues = z.output<typeof companyFormSchema>;

export const updateCompanySchema = companyFormSchema.extend({
  id: z.uuid(),
});

export const idSchema = z.object({ id: z.uuid() });
