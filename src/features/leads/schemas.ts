import { z } from "zod";

export const LEAD_STATUSES = [
  "new",
  "contacted",
  "qualified",
  "unqualified",
  "customer",
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  unqualified: "Unqualified",
  customer: "Customer",
};

// Terminal statuses — a lead here is done moving through the board.
export const CLOSED_LEAD_STATUSES: LeadStatus[] = ["unqualified", "customer"];

const optionalText = (max: number) => z.string().trim().max(max);

const optionalEmail = z
  .string()
  .trim()
  .max(255)
  .refine(
    (v) => v === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
    "Invalid email",
  );

const optionalUuid = z
  .string()
  .refine((v) => v === "" || z.uuid().safeParse(v).success, "Invalid id");

export const newLeadSchema = z.object({
  firstName: z.string().trim().min(1, "Required").max(100),
  lastName: optionalText(100),
  email: optionalEmail,
  phone: optionalText(50),
  companyId: optionalUuid,
  source: optionalText(100),
  status: z.enum(LEAD_STATUSES),
});

export type NewLeadValues = z.output<typeof newLeadSchema>;

export const updateLeadStatusSchema = z.object({
  id: z.uuid(),
  status: z.enum(LEAD_STATUSES),
});

export const bulkSetLeadStatusSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(500),
  status: z.enum(LEAD_STATUSES),
});

export const convertLeadSchema = z.object({
  id: z.uuid(),
  title: optionalText(200),
});

export const idSchema = z.object({ id: z.uuid() });
