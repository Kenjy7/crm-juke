import "server-only";
import { and, asc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  campaignRecipients,
  campaigns,
  companies,
  contacts,
  emailMessages,
  mailAccounts,
  type Campaign,
} from "@/lib/db/schema";
import { getAccessToken, sendViaGraph } from "@/features/mail-accounts/microsoft";
import { ensureUnsubscribeToken } from "@/features/marketing/unsubscribe";
import { applyMergeFields, mergeVars, renderCampaignEmail } from "./render";

// Bulk send, batched. Microsoft Graph throttles at roughly 30 messages a
// minute per mailbox, and a Netlify function has seconds — not minutes — to
// finish, so one run sends a slice and the next cron run picks up where it
// left off. A campaign is only "sent" once no pending recipient remains.

const BATCH_SIZE = 25;
const PAUSE_MS = 400;

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type CampaignRunResult = {
  campaigns: number;
  sent: number;
  failed: number;
  skipped: number;
  errors: { campaignId: string; message: string }[];
};

/** Campaigns that are due: queued and past their scheduled moment. */
async function dueCampaigns(campaignId?: string): Promise<Campaign[]> {
  const due = or(
    isNull(campaigns.scheduledAt),
    lte(campaigns.scheduledAt, new Date()),
  );

  return db
    .select()
    .from(campaigns)
    .where(
      and(
        inArray(campaigns.status, ["scheduled", "sending"]),
        campaignId ? eq(campaigns.id, campaignId) : due,
      ),
    )
    .orderBy(asc(campaigns.scheduledAt))
    .limit(5);
}

async function senderFor(campaign: Campaign) {
  if (!campaign.senderUserId) return null;
  const [account] = await db
    .select()
    .from(mailAccounts)
    .where(
      and(
        eq(mailAccounts.workspaceId, campaign.workspaceId),
        eq(mailAccounts.userId, campaign.senderUserId),
      ),
    )
    .limit(1);
  return account ?? null;
}

async function pendingRecipients(campaign: Campaign, batchSize: number) {
  return db
    .select({
      recipientId: campaignRecipients.id,
      email: campaignRecipients.email,
      contactId: contacts.id,
      firstName: contacts.firstName,
      lastName: contacts.lastName,
      companyId: contacts.companyId,
      companyName: companies.name,
      optOutAt: contacts.marketingOptOutAt,
      unsubscribeToken: contacts.unsubscribeToken,
    })
    .from(campaignRecipients)
    .innerJoin(contacts, eq(contacts.id, campaignRecipients.contactId))
    .leftJoin(companies, eq(companies.id, contacts.companyId))
    .where(
      and(
        eq(campaignRecipients.campaignId, campaign.id),
        eq(campaignRecipients.status, "pending"),
      ),
    )
    .orderBy(asc(campaignRecipients.createdAt))
    .limit(batchSize);
}

async function remainingCount(campaignId: string): Promise<number> {
  const [row] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(campaignRecipients)
    .where(
      and(
        eq(campaignRecipients.campaignId, campaignId),
        eq(campaignRecipients.status, "pending"),
      ),
    );
  return row?.count ?? 0;
}

async function finish(campaign: Campaign, error?: string) {
  await db
    .update(campaigns)
    .set({
      status: error ? "paused" : "sent",
      finishedAt: error ? null : new Date(),
      lastError: error ?? null,
    })
    .where(eq(campaigns.id, campaign.id));
}

/**
 * Sends one batch for every due campaign. Returns what it did so the cron
 * route can report it.
 */
export async function runCampaignSends(opts?: {
  campaignId?: string;
  // Smaller batches for an interactive "send now" click, which has to come
  // back within the request timeout.
  batchSize?: number;
}): Promise<CampaignRunResult> {
  const result: CampaignRunResult = {
    campaigns: 0,
    sent: 0,
    failed: 0,
    skipped: 0,
    errors: [],
  };

  const due = await dueCampaigns(opts?.campaignId);

  for (const campaign of due) {
    result.campaigns += 1;

    const account = await senderFor(campaign);
    if (!account) {
      result.errors.push({
        campaignId: campaign.id,
        message: "No connected mailbox for the sender — reconnect in Settings → Email.",
      });
      await finish(campaign, "Sender has no connected mailbox");
      continue;
    }

    if (campaign.status !== "sending") {
      await db
        .update(campaigns)
        .set({
          status: "sending",
          startedAt: campaign.startedAt ?? new Date(),
          lastError: null,
        })
        .where(eq(campaigns.id, campaign.id));
    }

    let token: string;
    try {
      token = await getAccessToken(account);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Mailbox auth failed";
      result.errors.push({ campaignId: campaign.id, message });
      await finish(campaign, message);
      continue;
    }

    const batch = await pendingRecipients(
      campaign,
      opts?.batchSize ?? BATCH_SIZE,
    );
    const senderName = account.displayName ?? account.email;

    for (const recipient of batch) {
      // The contact may have unsubscribed after the campaign was queued.
      if (recipient.optOutAt) {
        await db
          .update(campaignRecipients)
          .set({ status: "skipped", error: "Contact opted out" })
          .where(eq(campaignRecipients.id, recipient.recipientId));
        result.skipped += 1;
        continue;
      }

      try {
        const unsubscribeToken = await ensureUnsubscribeToken(
          recipient.contactId,
          recipient.unsubscribeToken,
        );

        const context = {
          recipientId: recipient.recipientId,
          email: recipient.email,
          firstName: recipient.firstName,
          lastName: recipient.lastName,
          companyName: recipient.companyName,
          unsubscribeToken,
        };

        const { html, text } = renderCampaignEmail({
          body: campaign.body,
          recipient: context,
          trackOpens: campaign.trackOpens,
          trackClicks: campaign.trackClicks,
          senderName,
        });

        const subject = applyMergeFields(campaign.subject, mergeVars(context));

        const sent = await sendViaGraph(token, {
          to: recipient.email,
          subject,
          text,
          html,
        });

        await db
          .update(campaignRecipients)
          .set({ status: "sent", sentAt: new Date(), error: null })
          .where(eq(campaignRecipients.id, recipient.recipientId));

        // Show up on the contact's timeline like any other mail we sent.
        await db.insert(emailMessages).values({
          workspaceId: campaign.workspaceId,
          direction: "outbound",
          status: "sent",
          messageId: sent.internetMessageId,
          threadKey: sent.conversationId,
          fromEmail: account.email,
          mailAccountId: account.id,
          toEmails: [recipient.email],
          subject,
          textBody: text,
          htmlBody: html,
          contactId: recipient.contactId,
          companyId: recipient.companyId,
          userId: campaign.senderUserId,
        });

        result.sent += 1;
      } catch (e) {
        const message = e instanceof Error ? e.message : "Send failed";
        await db
          .update(campaignRecipients)
          .set({ status: "failed", error: message.slice(0, 500) })
          .where(eq(campaignRecipients.id, recipient.recipientId));
        result.failed += 1;
      }

      await sleep(PAUSE_MS);
    }

    // Recompute counters from the recipient rows — cheaper to be correct
    // than to keep increments in sync across runs.
    const [totals] = await db
      .select({
        sent: sql<number>`count(*) filter (where status = 'sent')::int`,
        failed: sql<number>`count(*) filter (where status = 'failed')::int`,
      })
      .from(campaignRecipients)
      .where(eq(campaignRecipients.campaignId, campaign.id));

    await db
      .update(campaigns)
      .set({ sentCount: totals?.sent ?? 0, failedCount: totals?.failed ?? 0 })
      .where(eq(campaigns.id, campaign.id));

    if ((await remainingCount(campaign.id)) === 0) {
      await finish(campaign);
    }
  }

  return result;
}
