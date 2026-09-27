import { z } from "zod";

export const TICKET_STATUSES = [
  "open",
  "pending",
  "resolved",
  "closed",
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const TICKET_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];

export const TICKET_MESSAGE_KINDS = ["reply", "note"] as const;
export type TicketMessageKind = (typeof TICKET_MESSAGE_KINDS)[number];

const optionalUuid = z
  .string()
  .refine((v) => v === "" || z.uuid().safeParse(v).success, "Invalid");

const optionalDate = z
  .string()
  .refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Invalid date");

export const ticketFormSchema = z.object({
  subject: z.string().trim().min(1, "Required").max(200),
  description: z.string().trim().max(10_000),
  status: z.enum(TICKET_STATUSES),
  priority: z.enum(TICKET_PRIORITIES),
  contactId: optionalUuid,
  companyId: optionalUuid,
  dealId: optionalUuid,
  assigneeId: optionalUuid,
  dueDate: optionalDate,
});

export type TicketFormValues = z.output<typeof ticketFormSchema>;

export const updateTicketSchema = ticketFormSchema.extend({ id: z.uuid() });

export const idSchema = z.object({ id: z.uuid() });

export const setTicketStatusSchema = z.object({
  id: z.uuid(),
  status: z.enum(TICKET_STATUSES),
});

export const setTicketPrioritySchema = z.object({
  id: z.uuid(),
  priority: z.enum(TICKET_PRIORITIES),
});

export const assignTicketSchema = z.object({
  id: z.uuid(),
  assigneeId: optionalUuid,
});

export const ticketMessageSchema = z.object({
  ticketId: z.uuid(),
  kind: z.enum(TICKET_MESSAGE_KINDS),
  body: z.string().trim().min(1, "Write something first").max(10_000),
});

export const ticketFromEmailSchema = z.object({ emailId: z.uuid() });

export const TICKET_STATUS_LABELS: Record<TicketStatus, string> = {
  open: "Open",
  pending: "Waiting on customer",
  resolved: "Resolved",
  closed: "Closed",
};

export const TICKET_PRIORITY_LABELS: Record<TicketPriority, string> = {
  low: "Low",
  normal: "Normal",
  high: "High",
  urgent: "Urgent",
};
