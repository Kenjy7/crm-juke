import "server-only";
import { desc } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { apiKeys } from "@/lib/db/schema";

export async function listApiKeys() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx.select().from(apiKeys).orderBy(desc(apiKeys.createdAt)),
  );
}
