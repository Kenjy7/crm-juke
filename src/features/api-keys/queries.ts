import "server-only";
import { desc, getTableColumns } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { apiKeys } from "@/lib/db/schema";

const publicColumns = (() => {
  const { keyHash, ...rest } = getTableColumns(apiKeys);
  void keyHash;
  return rest;
})();

export async function listApiKeys() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx.select(publicColumns).from(apiKeys).orderBy(desc(apiKeys.createdAt)),
  );
}
