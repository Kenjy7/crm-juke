import "server-only";
import { randomBytes } from "node:crypto";
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  campaignRecipients,
  campaigns,
  contacts,
  outreach,
  outreachMessages,
  sequenceEnrollments,
} from "@/lib/db/schema";

// Opt-out handling. These run from public, unauthenticated routes (the
// links inside a mail), so everything goes through the service-role client
// and is scoped by the token itself — the token is the only credential.

function newToken(): string {
  return randomBytes(18).toString("base64url");
}

/** Returns the contact's unsubscribe token, creating one the first time. */
export async function ensureUnsubscribeToken(
  contactId: string,
  existing: string | null,
): Promise<string> {
  if (existing) return existing;
  const token = newToken();
  await db
    .update(contacts)
    .set({ unsubscribeToken: token })
    .where(eq(contacts.id, contactId));
  return token;
}

export async function findContactByUnsubscribeToken(token: string) {
  const [row] = await db
    .select({
      id: contacts.id,
      workspaceId: contacts.workspaceId,
      firstName: contacts.firstName,
      email: contacts.email,
      optOutAt: contacts.marketingOptOutAt,
    })
    .from(contacts)
    .where(eq(contacts.unsubscribeToken, token))
    .limit(1);
  return row ?? null;
}

/**
 * Records the opt-out: the contact stops receiving campaigns and sequence
 * steps, running enrollments are stopped, and the campaign it came from
 * gets credited with the unsubscribe.
 */
export async function applyUnsubscribe(
  token: string,
  recipientId?: string | null,
): Promise<boolean> {
  const contact = await findContactByUnsubscribeToken(token);
  if (!contact) return false;

  const now = new Date();

  if (!contact.optOutAt) {
    await db
      .update(contacts)
      .set({ marketingOptOutAt: now })
      .where(eq(contacts.id, contact.id));

    await db
      .update(sequenceEnrollments)
      .set({
        status: "stopped",
        stopReason: "unsubscribed",
        nextRunAt: null,
      })
      .where(
        and(
          eq(sequenceEnrollments.contactId, contact.id),
          eq(sequenceEnrollments.status, "active"),
        ),
      );
  }

  // Outreach: stop the sequence and drop whatever is still in the send
  // queue (the send job's checks would block it anyway).
  const stopped = await db
    .update(outreach)
    .set({
      status: "opted_out",
      sequenceStatus: "stopped",
      optedOutAt: now,
      nextActionAt: null,
      nextActionType: null,
    })
    .where(and(eq(outreach.contactId, contact.id), ne(outreach.status, "opted_out")))
    .returning({ id: outreach.id });
  if (stopped.length > 0) {
    await db
      .update(outreachMessages)
      .set({ status: "failed", error: "They unsubscribed before it went out." })
      .where(
        and(
          inArray(outreachMessages.outreachId, stopped.map((o) => o.id)),
          eq(outreachMessages.status, "approved"),
        ),
      );
  }

  if (recipientId) {
    const [recipient] = await db
      .update(campaignRecipients)
      .set({ unsubscribedAt: now })
      .where(
        and(
          eq(campaignRecipients.id, recipientId),
          eq(campaignRecipients.contactId, contact.id),
          sql`${campaignRecipients.unsubscribedAt} is null`,
        ),
      )
      .returning({ campaignId: campaignRecipients.campaignId });

    if (recipient) {
      await db
        .update(campaigns)
        .set({ unsubscribeCount: sql`${campaigns.unsubscribeCount} + 1` })
        .where(eq(campaigns.id, recipient.campaignId));
    }
  }

  return true;
}

/** Undo — for the "that was a mistake" link on the confirmation page. */
export async function resubscribe(token: string): Promise<boolean> {
  const contact = await findContactByUnsubscribeToken(token);
  if (!contact) return false;
  await db
    .update(contacts)
    .set({ marketingOptOutAt: null })
    .where(eq(contacts.id, contact.id));
  return true;
}
