import "server-only";
import { env } from "@/env";
import { isEmailConfigured, sendEmail } from "@/lib/email";

export type InviteEmailInput = {
  to: string;
  workspaceName: string;
  inviterName: string;
  role: string;
  token: string;
  expiresAt: Date;
};

/**
 * Sends the workspace invite email via Resend. Falls through silently when
 * Resend isn't configured — the action returns the accept URL on the
 * response so the user can copy/paste manually.
 */
export async function sendInviteEmail(input: InviteEmailInput): Promise<{
  sent: boolean;
  acceptUrl: string;
}> {
  const acceptUrl = `${env.NEXT_PUBLIC_APP_URL}/invite/${input.token}`;

  if (!isEmailConfigured()) {
    return { sent: false, acceptUrl };
  }

  const expires = input.expiresAt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const text = `Hi,

${input.inviterName} invited you to join the workspace "${input.workspaceName}" on Juke CRM as ${input.role}.

Accept the invitation here:
${acceptUrl}

The link expires on ${expires}.

If you didn't expect this email you can ignore it — the workspace can't see who has the link until you accept it.

— Juke CRM`;

  await sendEmail({
    to: input.to,
    subject: `${input.inviterName} invited you to ${input.workspaceName}`,
    text,
  });

  return { sent: true, acceptUrl };
}
