import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import {
  campaignRecipients,
  campaigns,
  companies,
  contacts,
  segments,
} from "@/lib/db/schema";

export async function listCampaigns() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select({
        id: campaigns.id,
        name: campaigns.name,
        subject: campaigns.subject,
        status: campaigns.status,
        scheduledAt: campaigns.scheduledAt,
        finishedAt: campaigns.finishedAt,
        recipientCount: campaigns.recipientCount,
        sentCount: campaigns.sentCount,
        failedCount: campaigns.failedCount,
        openCount: campaigns.openCount,
        clickCount: campaigns.clickCount,
        unsubscribeCount: campaigns.unsubscribeCount,
        createdAt: campaigns.createdAt,
        segmentName: segments.name,
      })
      .from(campaigns)
      .leftJoin(segments, eq(segments.id, campaigns.segmentId))
      .orderBy(desc(campaigns.createdAt)),
  );
}

export type CampaignListItem = Awaited<
  ReturnType<typeof listCampaigns>
>[number];

export async function getCampaign(id: string) {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [row] = await tx
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, id))
      .limit(1);
    return row ?? null;
  });
}

/** The recipient list with engagement, newest activity first. */
export async function listCampaignRecipients(campaignId: string, limit = 200) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select({
        id: campaignRecipients.id,
        email: campaignRecipients.email,
        status: campaignRecipients.status,
        sentAt: campaignRecipients.sentAt,
        openedAt: campaignRecipients.openedAt,
        openCount: campaignRecipients.openCount,
        clickedAt: campaignRecipients.clickedAt,
        clickCount: campaignRecipients.clickCount,
        unsubscribedAt: campaignRecipients.unsubscribedAt,
        error: campaignRecipients.error,
        contactId: contacts.id,
        firstName: contacts.firstName,
        lastName: contacts.lastName,
        companyName: companies.name,
      })
      .from(campaignRecipients)
      .innerJoin(contacts, eq(contacts.id, campaignRecipients.contactId))
      .leftJoin(companies, eq(companies.id, contacts.companyId))
      .where(eq(campaignRecipients.campaignId, campaignId))
      .orderBy(
        desc(campaignRecipients.clickedAt),
        desc(campaignRecipients.openedAt),
        desc(campaignRecipients.sentAt),
      )
      .limit(limit),
  );
}

export type CampaignRecipientRow = Awaited<
  ReturnType<typeof listCampaignRecipients>
>[number];

export async function getCampaignProgress(campaignId: string) {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [row] = await tx
      .select({
        total: sql<number>`count(*)::int`,
        pending: sql<number>`count(*) filter (where status = 'pending')::int`,
        sent: sql<number>`count(*) filter (where status = 'sent')::int`,
        failed: sql<number>`count(*) filter (where status = 'failed')::int`,
        skipped: sql<number>`count(*) filter (where status = 'skipped')::int`,
        opened: sql<number>`count(*) filter (where opened_at is not null)::int`,
        clicked: sql<number>`count(*) filter (where clicked_at is not null)::int`,
        unsubscribed: sql<number>`count(*) filter (where unsubscribed_at is not null)::int`,
      })
      .from(campaignRecipients)
      .where(eq(campaignRecipients.campaignId, campaignId));

    return (
      row ?? {
        total: 0,
        pending: 0,
        sent: 0,
        failed: 0,
        skipped: 0,
        opened: 0,
        clicked: 0,
        unsubscribed: 0,
      }
    );
  });
}

/** Campaign engagement for one contact — used on the contact timeline. */
export async function listContactCampaignActivity(contactId: string) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select({
        campaignId: campaigns.id,
        campaignName: campaigns.name,
        sentAt: campaignRecipients.sentAt,
        openedAt: campaignRecipients.openedAt,
        clickedAt: campaignRecipients.clickedAt,
        unsubscribedAt: campaignRecipients.unsubscribedAt,
      })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .where(
        and(
          eq(campaignRecipients.contactId, contactId),
          eq(campaignRecipients.status, "sent"),
        ),
      )
      .orderBy(desc(campaignRecipients.sentAt))
      .limit(20),
  );
}
