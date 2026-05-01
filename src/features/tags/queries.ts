import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { tagAssignments, tags } from "@/lib/db/schema";
import type { TagEntity } from "./schemas";

export async function listTags() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx.select().from(tags).orderBy(asc(tags.name)),
  );
}

export type TagListItem = Awaited<ReturnType<typeof listTags>>[number];

export async function getTagsFor(entity: TagEntity, entityId: string) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select({
        id: tags.id,
        name: tags.name,
        color: tags.color,
      })
      .from(tagAssignments)
      .innerJoin(tags, eq(tags.id, tagAssignments.tagId))
      .where(
        and(
          eq(tagAssignments.entity, entity),
          eq(tagAssignments.entityId, entityId),
        ),
      )
      .orderBy(asc(tags.name)),
  );
}

export async function getTagsForBulk(
  entity: TagEntity,
  entityIds: string[],
): Promise<Map<string, { id: string; name: string; color: string }[]>> {
  const result = new Map<
    string,
    { id: string; name: string; color: string }[]
  >();
  if (entityIds.length === 0) return result;

  const user = await requireUser();
  const rows = await withRLS(user.id, (tx) =>
    tx
      .select({
        entityId: tagAssignments.entityId,
        id: tags.id,
        name: tags.name,
        color: tags.color,
      })
      .from(tagAssignments)
      .innerJoin(tags, eq(tags.id, tagAssignments.tagId))
      .where(
        and(
          eq(tagAssignments.entity, entity),
          inArray(tagAssignments.entityId, entityIds),
        ),
      )
      .orderBy(asc(tags.name)),
  );

  for (const row of rows) {
    const list = result.get(row.entityId) ?? [];
    list.push({ id: row.id, name: row.name, color: row.color });
    result.set(row.entityId, list);
  }
  return result;
}
