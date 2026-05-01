import "server-only";
import { desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { webhookDeliveries, webhookEndpoints } from "@/lib/db/schema";

export async function listWebhooks() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(webhookEndpoints)
      .orderBy(desc(webhookEndpoints.createdAt)),
  );
}

export async function listRecentDeliveries(endpointId: string) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(webhookDeliveries)
      .where(eq(webhookDeliveries.endpointId, endpointId))
      .orderBy(desc(webhookDeliveries.createdAt))
      .limit(20),
  );
}
