import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { attachments } from "@/lib/db/schema";
import type { AttachmentEntity } from "./schemas";

export async function listAttachmentsFor(
  entity: AttachmentEntity,
  entityId: string,
) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(attachments)
      .where(
        and(
          eq(attachments.entity, entity),
          eq(attachments.entityId, entityId),
        ),
      )
      .orderBy(desc(attachments.createdAt)),
  );
}
