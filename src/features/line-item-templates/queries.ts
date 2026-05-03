import "server-only";
import { asc, eq } from "drizzle-orm";
import { requireUser, requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { lineItemTemplates } from "@/lib/db/schema";

export async function listLineItemTemplates() {
  const user = await requireUser();
  const { workspaceId } = await requireWorkspace();

  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(lineItemTemplates)
      .where(eq(lineItemTemplates.workspaceId, workspaceId))
      .orderBy(asc(lineItemTemplates.name)),
  );
}

export type LineItemTemplateRow = Awaited<
  ReturnType<typeof listLineItemTemplates>
>[number];
