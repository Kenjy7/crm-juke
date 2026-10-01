"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { attachments } from "@/lib/db/schema";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  ATTACHMENTS_BUCKET,
  getAdminSupabase,
  isStorageConfigured,
} from "@/lib/supabase/admin";
import { idSchema } from "./schemas";

const PATH_FOR = {
  company: "/companies",
  contact: "/contacts",
  deal: "/deals",
  quote: "/quotes",
  invoice: "/invoices",
} as const;

const signDownloadSchema = z.object({
  id: z.uuid(),
});

export const signAttachmentDownloadAction = workspaceActionClient
  .inputSchema(signDownloadSchema)
  .action(async ({ parsedInput, ctx }) => {
    if (!isStorageConfigured()) {
      throw new ActionError("Storage is not configured");
    }

    const [row] = await ctx.db
      .select()
      .from(attachments)
      .where(
        and(
          eq(attachments.id, parsedInput.id),
          eq(attachments.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);

    if (!row) throw new ActionError("Attachment not found");
    // The service role signs/deletes whatever path is stored; never step
    // outside this workspace's folder.
    if (
      !row.storagePath.startsWith(`${ctx.workspaceId}/`) ||
      row.storagePath.includes("..")
    ) {
      throw new ActionError("Attachment not found");
    }

    const supabase = getAdminSupabase();
    const { data, error } = await supabase.storage
      .from(ATTACHMENTS_BUCKET)
      .createSignedUrl(row.storagePath, 60, { download: row.fileName });

    if (error || !data?.signedUrl) {
      throw new ActionError("Failed to create download link");
    }

    return { url: data.signedUrl, fileName: row.fileName };
  });

export const deleteAttachmentAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .select()
      .from(attachments)
      .where(
        and(
          eq(attachments.id, parsedInput.id),
          eq(attachments.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);

    if (!row) throw new ActionError("Attachment not found");
    // The service role signs/deletes whatever path is stored; never step
    // outside this workspace's folder.
    if (
      !row.storagePath.startsWith(`${ctx.workspaceId}/`) ||
      row.storagePath.includes("..")
    ) {
      throw new ActionError("Attachment not found");
    }

    if (isStorageConfigured()) {
      const supabase = getAdminSupabase();
      await supabase.storage
        .from(ATTACHMENTS_BUCKET)
        .remove([row.storagePath])
        .catch(() => {
          // Storage delete failures shouldn't block the DB cleanup.
        });
    }

    await ctx.db
      .delete(attachments)
      .where(
        and(
          eq(attachments.id, parsedInput.id),
          eq(attachments.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath(`${PATH_FOR[row.entity]}/${row.entityId}`);
    return { id: row.id };
  });
