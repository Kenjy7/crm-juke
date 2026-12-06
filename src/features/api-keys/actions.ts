"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { apiKeys } from "@/lib/db/schema";
import { ActionError, adminActionClient } from "@/lib/safe-action";
import { generateKey } from "./auth";
import { assertNotDemo } from "@/lib/demo-guard";

const createSchema = z.object({
  name: z.string().trim().min(1, "Required").max(100),
  scope: z.enum(["read", "write"]),
});

const idSchema = z.object({ id: z.uuid() });

// Returns the raw key ONCE. After this it lives only as a SHA-256 hash.
export const createApiKeyAction = adminActionClient
  .inputSchema(createSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertNotDemo();
    const { raw, prefix, hash } = generateKey();

    const [row] = await ctx.db
      .insert(apiKeys)
      .values({
        workspaceId: ctx.workspaceId,
        name: parsedInput.name,
        keyPrefix: prefix,
        keyHash: hash,
        scope: parsedInput.scope,
        createdById: ctx.userId,
      })
      .returning({ id: apiKeys.id });

    if (!row) throw new ActionError("Failed to create key");

    revalidatePath("/settings/api");
    return { id: row.id, key: raw };
  });

export const revokeApiKeyAction = adminActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .update(apiKeys)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(apiKeys.id, parsedInput.id),
          eq(apiKeys.workspaceId, ctx.workspaceId),
        ),
      );
    revalidatePath("/settings/api");
    return { id: parsedInput.id };
  });
