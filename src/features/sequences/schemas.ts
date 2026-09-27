import { z } from "zod";

export const sequenceFormSchema = z.object({
  name: z.string().trim().min(1, "Required").max(120),
  description: z.string().trim().max(500),
  segmentId: z.uuid().nullable(),
  autoEnroll: z.boolean(),
  enabled: z.boolean(),
  stopOnReply: z.boolean(),
  stopOnDealWon: z.boolean(),
});

export type SequenceFormValues = z.output<typeof sequenceFormSchema>;

export const updateSequenceSchema = sequenceFormSchema.extend({
  id: z.uuid(),
});

export const stepFormSchema = z.object({
  sequenceId: z.uuid(),
  subject: z.string().trim().min(1, "Required").max(200),
  body: z.string().trim().min(1, "Required").max(20_000),
  // Days to wait after the previous step. Step one waits from enrolment.
  waitDays: z.number().int().min(0).max(365),
});

export const updateStepSchema = stepFormSchema.extend({ id: z.uuid() });

export const moveStepSchema = z.object({
  id: z.uuid(),
  direction: z.enum(["up", "down"]),
});

export const enrollSchema = z.object({
  sequenceId: z.uuid(),
  contactIds: z.array(z.uuid()).min(1).max(500),
});

export const enrollSegmentSchema = z.object({
  sequenceId: z.uuid(),
});

export const idSchema = z.object({ id: z.uuid() });

export const STOP_REASONS: Record<string, string> = {
  replied: "Replied",
  deal_won: "Deal won",
  unsubscribed: "Unsubscribed",
  manual: "Stopped by hand",
  no_steps: "Sequence has no steps",
  no_email: "Contact has no email",
};
