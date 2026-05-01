import "server-only";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { notifications } from "@/lib/db/schema";

export async function listNotifications(opts: { limit?: number } = {}) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(notifications)
      .where(eq(notifications.userId, user.id))
      .orderBy(desc(notifications.createdAt))
      .limit(opts.limit ?? 50),
  );
}

export async function getUnreadNotificationCount(): Promise<number> {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [row] = await tx
      .select({ value: count() })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, user.id),
          isNull(notifications.readAt),
        ),
      );
    return row?.value ?? 0;
  });
}
