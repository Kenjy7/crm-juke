"use server";

import crypto from "node:crypto";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { webhookEndpoints } from "@/lib/db/schema";
import { ActionError, adminActionClient } from "@/lib/safe-action";
import { assertPublicUrl, UnsafeUrlError } from "@/lib/ssrf";
import { assertNotDemo } from "@/lib/demo-guard";

const WEBHOOK_EVENTS = [
  "contact.created",
  "contact.updated",
  "company.created",
  "company.updated",
  "deal.created",
  "deal.updated",
  "deal.stage_changed",
  "deal.won",
  "deal.lost",
  "invoice.created",
  "invoice.paid",
  "quote.accepted",
] as const;

const upsertSchema = z.object({
  url: z.url().refine((v) => v.startsWith("https://"), "Webhook URL must use https://"),
  events: z.array(z.enum(WEBHOOK_EVENTS)).min(1, "Pick at least one event"),
  description: z.string().trim().max(500),
  enabled: z.boolean(),
});

const updateSchema = upsertSchema.extend({ id: z.uuid() });

async function ensurePublicWebhookUrl(url: string) {
  try {
    await assertPublicUrl(url, { httpsOnly: true });
  } catch (e) {
    throw new ActionError(
      e instanceof UnsafeUrlError ? e.message : "Invalid webhook URL",
    );
  }
}
const idSchema = z.object({ id: z.uuid() });

export const createWebhookAction = adminActionClient
  .inputSchema(upsertSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertNotDemo();
    await ensurePublicWebhookUrl(parsedInput.url);
    const secret = `whsec_${crypto.randomBytes(24).toString("base64url")}`;

    const [row] = await ctx.db
      .insert(webhookEndpoints)
      .values({
        workspaceId: ctx.workspaceId,
        url: parsedInput.url,
        events: parsedInput.events,
        secret,
        description:
          parsedInput.description.trim() === ""
            ? null
            : parsedInput.description.trim(),
        enabled: parsedInput.enabled,
      })
      .returning({ id: webhookEndpoints.id });

    if (!row) throw new ActionError("Failed to create webhook");

    revalidatePath("/settings/webhooks");
    return { id: row.id, secret };
  });

export const updateWebhookAction = adminActionClient
  .inputSchema(updateSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertNotDemo();
    await ensurePublicWebhookUrl(parsedInput.url);
    await ctx.db
      .update(webhookEndpoints)
      .set({
        url: parsedInput.url,
        events: parsedInput.events,
        description:
          parsedInput.description.trim() === ""
            ? null
            : parsedInput.description.trim(),
        enabled: parsedInput.enabled,
        consecutiveFailures: 0,
      })
      .where(
        and(
          eq(webhookEndpoints.id, parsedInput.id),
          eq(webhookEndpoints.workspaceId, ctx.workspaceId),
        ),
      );
    revalidatePath("/settings/webhooks");
    return { id: parsedInput.id };
  });

export const deleteWebhookAction = adminActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .delete(webhookEndpoints)
      .where(
        and(
          eq(webhookEndpoints.id, parsedInput.id),
          eq(webhookEndpoints.workspaceId, ctx.workspaceId),
        ),
      );
    revalidatePath("/settings/webhooks");
    return { id: parsedInput.id };
  });
