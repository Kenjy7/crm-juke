"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { externalCalendars } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import { fetchAndParseIcs } from "./ics-fetcher";
import {
  createCalendarSchema,
  idSchema,
  updateCalendarSchema,
} from "./schemas";
import { assertNotDemo } from "@/lib/demo-guard";

const PROBE_WINDOW_DAYS = 30;

function probeWindow() {
  const from = new Date();
  from.setDate(from.getDate() - 7);
  const to = new Date();
  to.setDate(to.getDate() + PROBE_WINDOW_DAYS);
  return { from, to };
}

export const createExternalCalendarAction = workspaceActionClient
  .inputSchema(createCalendarSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertNotDemo();
    // Probe the URL once before saving so we surface an obvious error
    // (404, timeout, malformed) before the user thinks it's connected.
    const probe = await fetchAndParseIcs(parsedInput.icsUrl, probeWindow());
    if (!probe.ok) throw new ActionError(probe.error);

    const [row] = await ctx.db
      .insert(externalCalendars)
      .values({
        workspaceId: ctx.workspaceId,
        userId: ctx.userId,
        name: parsedInput.name.trim(),
        icsUrl: parsedInput.icsUrl.trim(),
        color: parsedInput.color,
        lastSyncedAt: new Date(),
        lastEventCount: probe.events.length,
      })
      .returning({ id: externalCalendars.id });

    if (!row) throw new ActionError("Failed to save calendar");

    revalidatePath("/calendar");
    revalidatePath("/settings/calendar");
    return { id: row.id, eventCount: probe.events.length };
  });

export const updateExternalCalendarAction = workspaceActionClient
  .inputSchema(updateCalendarSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertNotDemo();
    const { id, ...rest } = parsedInput;

    const [existing] = await ctx.db
      .select({ id: externalCalendars.id, userId: externalCalendars.userId })
      .from(externalCalendars)
      .where(
        and(
          eq(externalCalendars.id, id),
          eq(externalCalendars.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);

    if (!existing) throw new ActionError("Calendar not found");
    if (existing.userId !== ctx.userId) {
      throw new ActionError("You can only edit your own calendar feeds");
    }

    const [row] = await ctx.db
      .update(externalCalendars)
      .set({
        name: rest.name.trim(),
        icsUrl: rest.icsUrl.trim(),
        color: rest.color,
        enabled: rest.enabled,
      })
      .where(eq(externalCalendars.id, id))
      .returning({ id: externalCalendars.id });

    if (!row) throw new ActionError("Calendar not found");

    revalidatePath("/calendar");
    revalidatePath("/settings/calendar");
    return { id: row.id };
  });

export const deleteExternalCalendarAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .delete(externalCalendars)
      .where(
        and(
          eq(externalCalendars.id, parsedInput.id),
          eq(externalCalendars.workspaceId, ctx.workspaceId),
          eq(externalCalendars.userId, ctx.userId),
        ),
      )
      .returning({ id: externalCalendars.id });

    if (!row) throw new ActionError("Calendar not found");

    revalidatePath("/calendar");
    revalidatePath("/settings/calendar");
    return { id: row.id };
  });
