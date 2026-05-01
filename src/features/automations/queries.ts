import "server-only";
import { asc, desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { automationRuns, automations } from "@/lib/db/schema";

export async function listAutomations() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(automations)
      .orderBy(asc(automations.position), asc(automations.createdAt)),
  );
}

export async function getAutomation(id: string) {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [row] = await tx
      .select()
      .from(automations)
      .where(eq(automations.id, id))
      .limit(1);
    return row ?? null;
  });
}

export async function listRecentRuns(automationId: string) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(automationRuns)
      .where(eq(automationRuns.automationId, automationId))
      .orderBy(desc(automationRuns.createdAt))
      .limit(20),
  );
}
