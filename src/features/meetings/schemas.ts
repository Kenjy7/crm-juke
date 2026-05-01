import { z } from "zod";

const optionalUuid = z
  .string()
  .refine(
    (v) => v === "" || z.uuid().safeParse(v).success,
    "Invalid",
  );

const isoDateTime = z
  .string()
  .refine(
    (v) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v),
    "Invalid datetime",
  );

export const meetingFormSchema = z.object({
  title: z.string().trim().min(1, "Required").max(200),
  description: z.string().trim().max(5000),
  location: z.string().trim().max(200),
  conferenceUrl: z.string().trim().max(500),
  startsAt: isoDateTime,
  endsAt: isoDateTime,
  allDay: z.boolean(),
  contactId: optionalUuid,
  companyId: optionalUuid,
  dealId: optionalUuid,
  attendeeEmails: z.string().trim().max(2000),
});

export type MeetingFormValues = z.output<typeof meetingFormSchema>;

export const updateMeetingSchema = meetingFormSchema.extend({
  id: z.uuid(),
});

export const idSchema = z.object({ id: z.uuid() });

// "2026-04-30T14:30" or "Jane <jane@x.com>, foo@bar.com"
export function parseAttendeeEmails(raw: string): {
  email: string;
  name: string | null;
}[] {
  const re = /^\s*(?:"?([^"<]+?)"?\s*)?<?([^<>\s,]+@[^<>\s,]+)>?\s*$/;
  return raw
    .split(/[\n,]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = re.exec(s);
      if (!m) return null;
      const [, name, email] = m;
      if (!email) return null;
      return { email: email.toLowerCase(), name: name?.trim() || null };
    })
    .filter((x): x is { email: string; name: string | null } => x !== null);
}
