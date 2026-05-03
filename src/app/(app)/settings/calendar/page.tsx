import { CalendarManager } from "@/features/external-calendars/components/calendar-manager";
import { listExternalCalendars } from "@/features/external-calendars/queries";
import { requireWorkspace } from "@/lib/auth";

export default async function CalendarSettingsPage() {
  const [calendars, { userId }] = await Promise.all([
    listExternalCalendars(),
    requireWorkspace(),
  ]);
  return <CalendarManager calendars={calendars} currentUserId={userId} />;
}
