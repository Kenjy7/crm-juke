import "server-only";
import { and, eq } from "drizzle-orm";
import { env } from "@/env";
import { db } from "@/lib/db";
import { mailAccounts } from "@/lib/db/schema";
import { isEmailConfigured, sendEmail, type SendEmailInput } from "@/lib/email";
import { getAccessToken, sendViaGraph } from "./microsoft";

type Sender = { userId: string; workspaceId: string };

async function findMailAccount({ userId, workspaceId }: Sender) {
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

/** True when this user can send CRM mail — via their mailbox or Resend. */
export async function canSendEmail(sender: Sender): Promise<boolean> {
  if (isEmailConfigured()) return true;
  return (await findMailAccount(sender)) !== null;
}

/**
 * Sends as the user: from their connected mailbox when they have one (so
 * the mail lands in their own Sent Items), otherwise through Resend from
 * EMAIL_FROM.
 */
export async function sendAsUser(sender: Sender, input: SendEmailInput) {
  const account = await findMailAccount(sender);
  if (account) {
    const token = await getAccessToken(account);
    const sent = await sendViaGraph(token, input);
    return {
      messageId: sent.internetMessageId,
      threadKey: sent.conversationId,
      fromEmail: account.email,
      mailAccountId: account.id,
    };
  }

  if (!isEmailConfigured()) {
    throw new Error(
      "Email is not set up. Connect your mailbox in Settings → Email.",
    );
  }
  const result = await sendEmail(input);
  return {
    messageId: result.id,
    threadKey: result.id,
    fromEmail: env.EMAIL_FROM ?? "system",
    mailAccountId: null,
  };
}
