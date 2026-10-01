import "server-only";
import { timingSafeEqual } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { signClick } from "@/features/campaigns/render";
import { db } from "@/lib/db";
import { campaignRecipients, campaigns } from "@/lib/db/schema";

// Open + click tracking for campaign mail. Called from public routes with
// nothing but the recipient id, so everything is scoped by that id and the
// service-role client. A bad id is a silent no-op: the pixel and the
// redirect must work regardless.

/** Records an open. First open also bumps the campaign's unique counter. */
export async function recordOpen(recipientId: string): Promise<void> {
  const [row] = await db
    .update(campaignRecipients)
    .set({
      openCount: sql`${campaignRecipients.openCount} + 1`,
      openedAt: sql`coalesce(${campaignRecipients.openedAt}, now())`,
    })
    .where(eq(campaignRecipients.id, recipientId))
    .returning({
      campaignId: campaignRecipients.campaignId,
      openCount: campaignRecipients.openCount,
    });

  if (row && row.openCount === 1) {
    await db
      .update(campaigns)
      .set({ openCount: sql`${campaigns.openCount} + 1` })
      .where(eq(campaigns.id, row.campaignId));
  }
}

function sameSig(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * Only targets we actually put in the mail may be followed: either the
 * link carries a valid signature, or (mail sent before signing existed)
 * the URL literally appears in that recipient's campaign body.
 */
async function isTrustedTarget(
  recipientId: string,
  target: string,
  sig: string | null,
): Promise<boolean> {
  if (sig) {
    const expected = signClick(recipientId, target);
    return expected !== null && sameSig(sig, expected);
  }
  if (!/^[0-9a-f-]{36}$/i.test(recipientId)) return false;
  const [row] = await db
    .select({ body: campaigns.body })
    .from(campaignRecipients)
    .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
    .where(eq(campaignRecipients.id, recipientId))
    .limit(1);
  return Boolean(row?.body.includes(target));
}

/**
 * Records a click and returns the URL to redirect to, or null when the
 * target isn't a plain http(s) link we sent — an open redirect is not
 * something an email footer should hand out.
 */
export async function recordClick(
  recipientId: string,
  target: string | null,
  sig: string | null,
): Promise<string | null> {
  if (!target) return null;

  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!(await isTrustedTarget(recipientId, target, sig))) return null;

  const [row] = await db
    .update(campaignRecipients)
    .set({
      clickCount: sql`${campaignRecipients.clickCount} + 1`,
      clickedAt: sql`coalesce(${campaignRecipients.clickedAt}, now())`,
      // A click is proof of an open, even when the pixel was blocked.
      openedAt: sql`coalesce(${campaignRecipients.openedAt}, now())`,
    })
    .where(eq(campaignRecipients.id, recipientId))
    .returning({
      campaignId: campaignRecipients.campaignId,
      clickCount: campaignRecipients.clickCount,
    });

  if (row && row.clickCount === 1) {
    await db
      .update(campaigns)
      .set({ clickCount: sql`${campaigns.clickCount} + 1` })
      .where(eq(campaigns.id, row.campaignId));
  }

  return url.toString();
}
