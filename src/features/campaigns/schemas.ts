import { z } from "zod";

export const CAMPAIGN_STATUSES = [
  "draft",
  "scheduled",
  "sending",
  "sent",
  "paused",
  "cancelled",
] as const;

export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export const CAMPAIGN_STATUS_LABELS: Record<CampaignStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  sending: "Sending",
  sent: "Sent",
  paused: "Paused",
  cancelled: "Cancelled",
};

// Placeholders you can use in a subject or body. Anything unknown is left
// as-is rather than blanked, so a typo is visible instead of silent.
export const MERGE_FIELDS = [
  { key: "first_name", label: "First name" },
  { key: "last_name", label: "Last name" },
  { key: "full_name", label: "Full name" },
  { key: "company", label: "Company" },
  { key: "email", label: "Email" },
] as const;

export const campaignFormSchema = z.object({
  name: z.string().trim().min(1, "Required").max(120),
  subject: z.string().trim().min(1, "Required").max(200),
  body: z.string().trim().min(1, "Write something to send").max(50_000),
  segmentId: z.uuid().nullable(),
  trackOpens: z.boolean(),
  trackClicks: z.boolean(),
});

export type CampaignFormValues = z.output<typeof campaignFormSchema>;

export const createCampaignSchema = campaignFormSchema.partial({
  subject: true,
  body: true,
  trackOpens: true,
  trackClicks: true,
});

export const updateCampaignSchema = campaignFormSchema.extend({
  id: z.uuid(),
});

export const idSchema = z.object({ id: z.uuid() });

export const sendCampaignSchema = z.object({
  id: z.uuid(),
  // Absent = send as soon as the next cron run picks it up.
  scheduledAt: z.iso.datetime({ offset: true }).nullable(),
});

export const sendTestSchema = z.object({
  id: z.uuid(),
  to: z.email(),
});
