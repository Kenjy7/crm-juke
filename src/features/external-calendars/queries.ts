import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { requireUser, requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { externalCalendars } from "@/lib/db/schema";
import {
  fetchAndParseIcs,
  type ExternalEvent,
} from "@/features/external-calendars/ics-fetcher";
import type { CalendarColor } from "@/features/external-calendars/schemas";

export async function listExternalCalendars() {
  const user = await requireUser();
  const { workspaceId } = await requireWorkspace();

  const rows = await withRLS(user.id, (tx) =>
    tx
      .select()
      .from(externalCalendars)
      .where(eq(externalCalendars.workspaceId, workspaceId))
      .orderBy(asc(externalCalendars.createdAt)),
  );
  // A private ICS URL grants full read access to that person's calendar —
  // only its owner gets to see it.
  return rows.map((r) =>
    r.userId === user.id ? r : { ...r, icsUrl: "" },
  );
}

export type ExternalCalendarRow = Awaited<
  ReturnType<typeof listExternalCalendars>
>[number];

export type SharedCalendarEvent = ExternalEvent & {
  calendarId: string;
  calendarName: string;
  calendarColor: CalendarColor;
  ownerUserId: string;
};

/**
 * Fetch + merge events from every enabled feed in the workspace, plus
 * persist sync metadata (last_synced_at, event count, error). Failures on
 * one feed never block the others — each feed reports its own error state.
 */
export async function listSharedCalendarEvents(opts: {
  from: Date;
  to: Date;
}): Promise<SharedCalendarEvent[]> {
  const user = await requireUser();
  const { workspaceId } = await requireWorkspace();

  return withRLS(user.id, async (tx) => {
    const feeds = await tx
      .select()
      .from(externalCalendars)
      .where(
        and(
          eq(externalCalendars.workspaceId, workspaceId),
          eq(externalCalendars.enabled, true),
        ),
      );

    if (feeds.length === 0) return [];

    const results = await Promise.all(
      feeds.map(async (feed) => {
        const result = await fetchAndParseIcs(feed.icsUrl, opts);
        // Persist sync state — best-effort; silent on failure to avoid
        // dragging down rendering.
        try {
          await tx
            .update(externalCalendars)
            .set({
              lastSyncedAt: new Date(),
              lastEventCount: result.ok ? result.events.length : null,
              lastError: result.ok ? null : result.error,
            })
            .where(eq(externalCalendars.id, feed.id));
        } catch {
          /* ignore */
        }
        if (!result.ok) return [] as SharedCalendarEvent[];
        return result.events.map(
          (e): SharedCalendarEvent => ({
            ...e,
            calendarId: feed.id,
            calendarName: feed.name,
            calendarColor: feed.color as CalendarColor,
            ownerUserId: feed.userId,
          }),
        );
      }),
    );

    return results
      .flat()
      .sort((a, b) => a.start.getTime() - b.start.getTime());
  });
}
