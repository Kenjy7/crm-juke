"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { notifications } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";

const idSchema = z.object({ id: z.uuid() });

export const markNotificationReadAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(notifications.id, parsedInput.id),
          eq(notifications.userId, ctx.userId),
          eq(notifications.workspaceId, ctx.workspaceId),
        ),
      )
      .returning({ id: notifications.id });

    if (!row) throw new ActionError("Notification not found");

    revalidatePath("/notifications");
    return { id: row.id };
  });

export const markAllNotificationsReadAction = workspaceActionClient
  .inputSchema(z.object({}))
  .action(async ({ ctx }) => {
    await ctx.db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(notifications.userId, ctx.userId),
          eq(notifications.workspaceId, ctx.workspaceId),
          isNull(notifications.readAt),
        ),
      );

    revalidatePath("/notifications");
    return { ok: true };
  });

export const deleteNotificationAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .delete(notifications)
      .where(
        and(
          eq(notifications.id, parsedInput.id),
          eq(notifications.userId, ctx.userId),
          eq(notifications.workspaceId, ctx.workspaceId),
        ),
      )
      .returning({ id: notifications.id });

    if (!row) throw new ActionError("Notification not found");

    revalidatePath("/notifications");
    return { id: row.id };
  });
