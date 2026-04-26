import "server-only";
import { desc } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { activities } from "@/lib/db/schema";

export async function listRecentActivity(limit = 20) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(activities)
      .orderBy(desc(activities.createdAt))
      .limit(limit),
  );
}

export type ActivityListItem = Awaited<
  ReturnType<typeof listRecentActivity>
>[number];
