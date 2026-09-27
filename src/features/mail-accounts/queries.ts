import "server-only";
import { eq } from "drizzle-orm";
import { cache } from "react";
import { requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { mailAccounts } from "@/lib/db/schema";
import { canSendEmail } from "./send";

/** The current user's connected mailbox — never includes token columns. */
export async function getMyMailAccount() {
  const { userId, workspaceId } = await requireWorkspace();
  const [row] = await withRLS(userId, (tx) =>
    tx
      .select({
        id: mailAccounts.id,
        provider: mailAccounts.provider,
        email: mailAccounts.email,
        displayName: mailAccounts.displayName,
        lastSyncedAt: mailAccounts.lastSyncedAt,
        lastError: mailAccounts.lastError,
        autoCreateLeadsSince: mailAccounts.autoCreateLeadsSince,
        createdAt: mailAccounts.createdAt,
      })
      .from(mailAccounts)
      .where(eq(mailAccounts.workspaceId, workspaceId))
      .limit(1),
  );
  return row ?? null;
}

export type MyMailAccount = Awaited<ReturnType<typeof getMyMailAccount>>;

export const canCurrentUserSendEmail = cache(async () => {
  const { userId, workspaceId } = await requireWorkspace();
  return canSendEmail({ userId, workspaceId });
});
