"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { mailAccounts } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import { syncMailAccount } from "./sync";
import { assertNotDemo } from "@/lib/demo-guard";

// Background sync from the browser skips runs closer together than this.
const AUTO_SYNC_INTERVAL_MS = 5 * 60 * 1000;

async function loadOwnAccount(userId: string, workspaceId: string) {
  // Service-role read: the sync needs the token columns, which RLS-scoped
  // queries deliberately never select. Scoped to the caller explicitly.
  const [account] = await db
    .select()
    .from(mailAccounts)
    .where(
      and(
        eq(mailAccounts.userId, userId),
        eq(mailAccounts.workspaceId, workspaceId),
      ),
    )
    .limit(1);
  return account ?? null;
}

export const syncMyMailboxAction = workspaceActionClient
  .inputSchema(z.object({ onlyIfStale: z.boolean().default(false) }))
  .action(async ({ parsedInput, ctx }) => {
    assertNotDemo();
    const account = await loadOwnAccount(ctx.userId, ctx.workspaceId);
    if (!account) {
      if (parsedInput.onlyIfStale) return { stored: 0, skipped: true };
      throw new ActionError("No mailbox connected");
    }

    if (
      parsedInput.onlyIfStale &&
      account.lastSyncedAt &&
      Date.now() - account.lastSyncedAt.getTime() < AUTO_SYNC_INTERVAL_MS
    ) {
      return { stored: 0, skipped: true };
    }

    const result = await syncMailAccount(account);
    if (result.error && !parsedInput.onlyIfStale) {
      throw new ActionError(result.error);
    }
    if (result.stored > 0) revalidatePath("/inbox");
    revalidatePath("/settings/email");
    return { stored: result.stored, skipped: false };
  });

export const disconnectMailboxAction = workspaceActionClient
  .inputSchema(z.object({}))
  .action(async ({ ctx }) => {
    // Synced messages stay on the contacts; they just lose the link to
    // the mailbox (FK is ON DELETE SET NULL).
    await ctx.db
      .delete(mailAccounts)
      .where(
        and(
          eq(mailAccounts.userId, ctx.userId),
          eq(mailAccounts.workspaceId, ctx.workspaceId),
        ),
      );
    revalidatePath("/settings/email");
    return { ok: true };
  });

export const setAutoCreateLeadsAction = workspaceActionClient
  .inputSchema(z.object({ enabled: z.boolean() }))
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .update(mailAccounts)
      .set(
        parsedInput.enabled
          ? {
              autoCreateLeadsSince: new Date(),
              // Delta links pin their $select; restart the inbox round so
              // Graph returns inferenceClassification (the newsletter
              // filter). Re-stored mail upserts, and nothing before the
              // timestamp above becomes a lead.
              inboxSyncLink: null,
            }
          : { autoCreateLeadsSince: null },
      )
      .where(
        and(
          eq(mailAccounts.userId, ctx.userId),
          eq(mailAccounts.workspaceId, ctx.workspaceId),
        ),
      )
      .returning({ id: mailAccounts.id });
    if (!row) throw new ActionError("No mailbox connected");
    revalidatePath("/settings/email");
    return { enabled: parsedInput.enabled };
  });
