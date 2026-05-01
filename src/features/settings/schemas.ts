import { z } from "zod";

export const workspaceSettingsSchema = z.object({
  name: z.string().trim().min(1, "Required").max(100),
});

const country2 = z
  .string()
  .refine(
    (v) => v === "" || /^[A-Z]{2}$/.test(v.toUpperCase()),
    "Use 2-letter country code",
  );

const ratePct = z
  .string()
  .refine((v) => {
    const n = Number(v.trim().replace(",", "."));
    return Number.isFinite(n) && n >= 0 && n <= 100;
  }, "Use a number between 0 and 100");

export const issuerSettingsSchema = z.object({
  issuerLegalName: z.string().trim().max(200),
  issuerVatNumber: z.string().trim().max(40),
  issuerEmail: z.string().trim().max(200),
  issuerPhone: z.string().trim().max(40),
  issuerWebsite: z.string().trim().max(200),
  issuerAddressLine1: z.string().trim().max(200),
  issuerAddressLine2: z.string().trim().max(200),
  issuerPostalCode: z.string().trim().max(20),
  issuerCity: z.string().trim().max(100),
  issuerCountry: country2,
  issuerIban: z.string().trim().max(40),
  issuerBic: z.string().trim().max(20),
  defaultCurrency: z.enum([
    "EUR",
    "USD",
    "GBP",
    "CHF",
    "DKK",
    "SEK",
    "NOK",
  ]),
  defaultVatRate: ratePct,
  quoteFooterNote: z.string().trim().max(2000),
  peppolEnabled: z.boolean(),
  peppolEndpointId: z.string().trim().max(200),
  peppolEndpointScheme: z.string().trim().max(40),
});

export type IssuerSettingsValues = z.output<typeof issuerSettingsSchema>;

export const updateEmailSchema = z.object({
  email: z.email("Invalid email"),
});

export const changePasswordSchema = z.object({
  password: z.string().min(8, "At least 8 characters"),
});

export const trashTargetSchema = z.object({
  type: z.enum(["company", "contact", "deal"]),
  id: z.uuid(),
});

export type WorkspaceSettingsValues = z.output<typeof workspaceSettingsSchema>;
export type UpdateEmailValues = z.output<typeof updateEmailSchema>;
export type ChangePasswordValues = z.output<typeof changePasswordSchema>;
