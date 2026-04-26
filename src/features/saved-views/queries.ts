import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { requireUser, requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { savedViews } from "@/lib/db/schema";
import type { SavedViewEntity } from "./schemas";

export async function listSavedViewsFor(entity: SavedViewEntity) {
  const user = await requireUser();
  const { workspaceId } = await requireWorkspace();

  return withRLS(user.id, (tx) =>
    tx
      .select({
        id: savedViews.id,
        name: savedViews.name,
        queryString: savedViews.queryString,
      })
      .from(savedViews)
      .where(
        and(
          eq(savedViews.workspaceId, workspaceId),
          eq(savedViews.userId, user.id),
          eq(savedViews.entity, entity),
        ),
      )
      .orderBy(asc(savedViews.name)),
  );
}

export type SavedViewRow = Awaited<
  ReturnType<typeof listSavedViewsFor>
>[number];
