import { z } from "zod";

export const AUTOMATION_TRIGGERS = [
  "deal_stage_changed",
  "deal_created",
  "deal_won",
  "deal_lost",
  "invoice_paid",
  "invoice_overdue",
  "contact_created",
  "task_overdue",
] as const;

export const automationTriggerEnum = z.enum(AUTOMATION_TRIGGERS);
export type AutomationTrigger = z.infer<typeof automationTriggerEnum>;

export const TRIGGER_LABELS: Record<AutomationTrigger, string> = {
  deal_stage_changed: "Deal stage changes",
  deal_created: "Deal is created",
  deal_won: "Deal is marked Won",
  deal_lost: "Deal is marked Lost",
  invoice_paid: "Invoice is paid",
  invoice_overdue: "Invoice goes overdue",
  contact_created: "Contact is created",
  task_overdue: "Task goes overdue",
};

// Action shapes — kept narrow so the engine validates each step.
export const createTaskActionConfig = z.object({
  type: z.literal("create_task"),
  config: z.object({
    titleTemplate: z.string().trim().min(1).max(200),
    description: z.string().trim().max(2000),
    dueInDays: z.number().int().min(0).max(365),
    assignSelf: z.boolean(),
  }),
});

export const sendNotificationActionConfig = z.object({
  type: z.literal("send_notification"),
  config: z.object({
    titleTemplate: z.string().trim().min(1).max(200),
    bodyTemplate: z.string().trim().max(1000),
  }),
});

export const setDealCloseReasonActionConfig = z.object({
  type: z.literal("set_deal_close_reason"),
  config: z.object({
    reason: z.string().trim().min(1).max(120),
  }),
});

export const automationActionConfig = z.discriminatedUnion("type", [
  createTaskActionConfig,
  sendNotificationActionConfig,
  setDealCloseReasonActionConfig,
]);

export type AutomationAction = z.infer<typeof automationActionConfig>;

export const ACTION_TYPES = [
  "create_task",
  "send_notification",
  "set_deal_close_reason",
] as const;

export const ACTION_LABELS: Record<(typeof ACTION_TYPES)[number], string> = {
  create_task: "Create task",
  send_notification: "Notify members",
  set_deal_close_reason: "Set deal close reason",
};

export const automationFormSchema = z.object({
  name: z.string().trim().min(1, "Required").max(100),
  description: z.string().trim().max(500),
  trigger: automationTriggerEnum,
  triggerStageKind: z.enum(["any", "open", "won", "lost"]),
  enabled: z.boolean(),
  actions: z.array(automationActionConfig).min(1, "Add at least one action"),
});

export type AutomationFormValues = z.output<typeof automationFormSchema>;

export const updateAutomationSchema = automationFormSchema.extend({
  id: z.uuid(),
});

export const idSchema = z.object({ id: z.uuid() });
