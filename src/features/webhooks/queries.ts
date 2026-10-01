import "server-only";
import { desc, eq, getTableColumns } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { webhookDeliveries, webhookEndpoints } from "@/lib/db/schema";

// Everything except the signing secret — it is shown once on creation and
// must not ride along in every page payload.
const publicColumns = (() => {
  const { secret, ...rest } = getTableColumns(webhookEndpoints);
  void secret;
  return rest;
})();

export async function listWebhooks() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select(publicColumns)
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
