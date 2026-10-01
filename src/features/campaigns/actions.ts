"use server";

import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import {
  campaignRecipients,
  campaigns,
  mailAccounts,
  segments,
} from "@/lib/db/schema";
import {
  ActionError,
  adminActionClient,
  workspaceActionClient,
} from "@/lib/safe-action";
import { selectSegmentMembers } from "@/features/segments/queries";
import { parseRules } from "@/features/segments/schemas";
import { getAccessToken, sendViaGraph } from "@/features/mail-accounts/microsoft";
import { applyMergeFields, mergeVars, renderCampaignEmail } from "./render";
import { runCampaignSends } from "./sender";
import {
  createCampaignSchema,
  idSchema,
  sendCampaignSchema,
  sendTestSchema,
  updateCampaignSchema,
} from "./schemas";

// Editing stops once the first mail is out: half a list getting one
// version and half another is worse than living with a typo.
const EDITABLE: ("draft" | "scheduled")[] = ["draft", "scheduled"];

async function requireCampaign(
  db: Parameters<typeof selectSegmentMembers>[0],
  workspaceId: string,
  id: string,
) {
  const [row] = await db
    .select()
    .from(campaigns)
    .where(and(eq(campaigns.id, id), eq(campaigns.workspaceId, workspaceId)))
    .limit(1);
  if (!row) throw new ActionError("Campaign not found");
  return row;
}

export const createCampaignAction = workspaceActionClient
  .inputSchema(createCampaignSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [row] = await ctx.db
      .insert(campaigns)
      .values({
        workspaceId: ctx.workspaceId,
        name: parsedInput.name,
        subject: parsedInput.subject ?? parsedInput.name,
        body: parsedInput.body ?? "",
        segmentId: parsedInput.segmentId,
        trackOpens: parsedInput.trackOpens ?? true,
        trackClicks: parsedInput.trackClicks ?? true,
      })
      .returning({ id: campaigns.id });

    if (!row) throw new ActionError("Failed to create campaign");

    revalidatePath("/marketing");
    return { id: row.id };
  });

export const updateCampaignAction = workspaceActionClient
  .inputSchema(updateCampaignSchema)
  .action(async ({ parsedInput, ctx }) => {
    const campaign = await requireCampaign(
      ctx.db,
      ctx.workspaceId,
      parsedInput.id,
    );
    if (!EDITABLE.includes(campaign.status as (typeof EDITABLE)[number])) {
      throw new ActionError("This campaign has already started sending.");
    }

    await ctx.db
      .update(campaigns)
      .set({
        name: parsedInput.name,
        subject: parsedInput.subject,
        body: parsedInput.body,
        segmentId: parsedInput.segmentId,
        trackOpens: parsedInput.trackOpens,
        trackClicks: parsedInput.trackClicks,
      })
      .where(eq(campaigns.id, parsedInput.id));

    revalidatePath(`/marketing/campaigns/${parsedInput.id}`);
    revalidatePath("/marketing");
    return { id: parsedInput.id };
  });

/**
 * Freezes the audience and queues the campaign. Recipients are written
 * once: re-queueing a paused campaign keeps everyone who already got it.
 */
export const queueCampaignAction = adminActionClient
  .inputSchema(sendCampaignSchema)
  .action(async ({ parsedInput, ctx }) => {
    const campaign = await requireCampaign(
      ctx.db,
      ctx.workspaceId,
      parsedInput.id,
    );
    if (campaign.status === "sending" || campaign.status === "sent") {
      throw new ActionError("This campaign is already on its way.");
    }
    if (!campaign.body.trim()) {
      throw new ActionError("Write the email before sending it.");
    }

    const [mailbox] = await ctx.db
      .select({ id: mailAccounts.id })
      .from(mailAccounts)
      .where(
        and(
          eq(mailAccounts.workspaceId, ctx.workspaceId),
          eq(mailAccounts.userId, ctx.userId),
        ),
      )
      .limit(1);
    if (!mailbox) {
      throw new ActionError(
        "Connect your mailbox in Settings → Email before sending a campaign.",
      );
    }

    // Resolve the audience now — this is the snapshot that gets mailed.
    let members: { id: string; email: string | null }[] = [];
    if (campaign.segmentId) {
      const [segment] = await ctx.db
        .select()
        .from(segments)
        .where(
          and(
            eq(segments.id, campaign.segmentId),
            eq(segments.workspaceId, ctx.workspaceId),
          ),
        )
        .limit(1);
      if (!segment) throw new ActionError("The segment no longer exists.");
      members = await selectSegmentMembers(
        ctx.db,
        ctx.workspaceId,
        segment.match,
        parseRules(segment.rules),
      );
    } else {
      // No segment = everyone who hasn't opted out.
      members = await selectSegmentMembers(ctx.db, ctx.workspaceId, "all", []);
    }

    const rows = members
      .filter((m): m is { id: string; email: string } => Boolean(m.email))
      .map((m) => ({
        workspaceId: ctx.workspaceId,
        campaignId: campaign.id,
        contactId: m.id,
        email: m.email.toLowerCase(),
      }));

    if (rows.length === 0) {
      throw new ActionError("This audience is empty — nobody to send to.");
    }

    for (let i = 0; i < rows.length; i += 200) {
      await ctx.db
        .insert(campaignRecipients)
        .values(rows.slice(i, i + 200))
        .onConflictDoNothing();
    }

    const [totals] = await ctx.db
      .select({ count: sql<number>`count(*)::int` })
      .from(campaignRecipients)
      .where(eq(campaignRecipients.campaignId, campaign.id));

    await ctx.db
      .update(campaigns)
      .set({
        status: "scheduled",
        scheduledAt: parsedInput.scheduledAt
          ? new Date(parsedInput.scheduledAt)
          : null,
        senderUserId: ctx.userId,
        recipientCount: totals?.count ?? rows.length,
        lastError: null,
      })
      .where(eq(campaigns.id, campaign.id));

    revalidatePath(`/marketing/campaigns/${campaign.id}`);
    revalidatePath("/marketing");
    return { id: campaign.id, recipients: totals?.count ?? rows.length };
  });

/**
 * Sends the next slice right away instead of waiting for the cron. Kept
 * small so the request comes back quickly; the rest follows automatically.
 */
export const sendNextBatchAction = adminActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const campaign = await requireCampaign(
      ctx.db,
      ctx.workspaceId,
      parsedInput.id,
    );
    if (campaign.status !== "scheduled" && campaign.status !== "sending") {
      throw new ActionError("Queue the campaign first.");
    }

    const result = await runCampaignSends({
      campaignId: campaign.id,
      batchSize: 10,
    });

    revalidatePath(`/marketing/campaigns/${campaign.id}`);
    revalidatePath("/marketing");
    return result;
  });

export const pauseCampaignAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .update(campaigns)
      .set({ status: "paused" })
      .where(
        and(
          eq(campaigns.id, parsedInput.id),
          eq(campaigns.workspaceId, ctx.workspaceId),
          inArray(campaigns.status, ["scheduled", "sending"]),
        ),
      );
    revalidatePath(`/marketing/campaigns/${parsedInput.id}`);
    return { id: parsedInput.id };
  });

export const resumeCampaignAction = adminActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .update(campaigns)
      .set({ status: "scheduled", scheduledAt: null, lastError: null })
      .where(
        and(
          eq(campaigns.id, parsedInput.id),
          eq(campaigns.workspaceId, ctx.workspaceId),
          eq(campaigns.status, "paused"),
        ),
      );
    revalidatePath(`/marketing/campaigns/${parsedInput.id}`);
    return { id: parsedInput.id };
  });

/** Stops a campaign for good; anyone still pending never gets it. */
export const cancelCampaignAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const campaign = await requireCampaign(
      ctx.db,
      ctx.workspaceId,
      parsedInput.id,
    );
    if (campaign.status === "sent") {
      throw new ActionError("This campaign has already been sent.");
    }

    await ctx.db
      .update(campaignRecipients)
      .set({ status: "skipped", error: "Campaign cancelled" })
      .where(
        and(
          eq(campaignRecipients.campaignId, campaign.id),
          eq(campaignRecipients.status, "pending"),
        ),
      );

    await ctx.db
      .update(campaigns)
      .set({ status: "cancelled", finishedAt: new Date() })
      .where(eq(campaigns.id, campaign.id));

    revalidatePath(`/marketing/campaigns/${campaign.id}`);
    revalidatePath("/marketing");
    return { id: campaign.id };
  });

export const deleteCampaignAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    const campaign = await requireCampaign(
      ctx.db,
      ctx.workspaceId,
      parsedInput.id,
    );
    if (campaign.status === "sending") {
      throw new ActionError("Pause the campaign before deleting it.");
    }

    await ctx.db.delete(campaigns).where(eq(campaigns.id, campaign.id));
    revalidatePath("/marketing");
    return { id: campaign.id };
  });

/** Sends one copy to an address you choose, rendered exactly as it will go out. */
export const sendTestAction = workspaceActionClient
  .inputSchema(sendTestSchema)
  .action(async ({ parsedInput, ctx }) => {
    const campaign = await requireCampaign(
      ctx.db,
      ctx.workspaceId,
      parsedInput.id,
    );
    if (!campaign.body.trim()) {
      throw new ActionError("Write the email first.");
    }

    const [account] = await ctx.db
      .select()
      .from(mailAccounts)
      .where(
        and(
          eq(mailAccounts.workspaceId, ctx.workspaceId),
          eq(mailAccounts.userId, ctx.userId),
        ),
      )
      .limit(1);
    if (!account) {
      throw new ActionError(
        "Connect your mailbox in Settings → Email to send a test.",
      );
    }

    const recipient = {
      // No recipient row for a test: tracking links point at an id that
      // doesn't exist, so a test can never skew the campaign's numbers.
      recipientId: "00000000-0000-0000-0000-000000000000",
      email: parsedInput.to,
      firstName: "Test",
      lastName: null,
      companyName: "Test Company",
      // A token that resolves to nobody — the footer link is visible in the
      // test but can't opt a real contact out.
      unsubscribeToken: "test-preview",
    };

    const { html, text } = renderCampaignEmail({
      body: campaign.body,
      recipient,
      trackOpens: false,
      trackClicks: false,
      senderName: account.displayName ?? account.email,
    });

    const token = await getAccessToken(account);
    await sendViaGraph(token, {
      to: parsedInput.to,
      subject: `[Test] ${applyMergeFields(campaign.subject, mergeVars(recipient))}`,
      text,
      html,
    });

    return { ok: true };
  });
