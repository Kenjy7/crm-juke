import "server-only";
import { and, asc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { customFieldDefinitions } from "@/lib/db/schema";
import type { CustomFieldEntity } from "./schemas";

export async function listDefinitions(entity?: CustomFieldEntity) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(customFieldDefinitions)
      .where(entity ? eq(customFieldDefinitions.entity, entity) : undefined)
      .orderBy(
        asc(customFieldDefinitions.entity),
        asc(customFieldDefinitions.position),
        asc(customFieldDefinitions.label),
      ),
  );
}

export async function listDefinitionsFor(entity: CustomFieldEntity) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(customFieldDefinitions)
      .where(eq(customFieldDefinitions.entity, entity))
      .orderBy(
        asc(customFieldDefinitions.position),
        asc(customFieldDefinitions.label),
      ),
  );
}

export async function getDefinition(id: string) {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [row] = await tx
      .select()
      .from(customFieldDefinitions)
      .where(eq(customFieldDefinitions.id, id))
      .limit(1);
    return row ?? null;
  });
}
