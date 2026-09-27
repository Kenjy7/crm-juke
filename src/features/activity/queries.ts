import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { activities } from "@/lib/db/schema";

export type ActivityObjectType =
  | "contact"
  | "company"
  | "deal"
  | "task"
  | "note"
  | "quote"
  | "invoice"
  | "ticket";

export async function listActivitiesFor(
  objectType: ActivityObjectType,
  objectId: string,
) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(activities)
      .where(
        and(
          eq(activities.objectType, objectType),
          eq(activities.objectId, objectId),
        ),
      )
      .orderBy(desc(activities.createdAt)),
  );
}
