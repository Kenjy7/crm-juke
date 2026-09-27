import "server-only";
import { Resend } from "resend";
import { env } from "@/env";

let cachedClient: Resend | null = null;

export function isEmailConfigured(): boolean {
  return Boolean(env.RESEND_API_KEY && env.EMAIL_FROM);
}

function getClient(): Resend {
  if (!env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY is not set");
  }
  cachedClient ??= new Resend(env.RESEND_API_KEY);
  return cachedClient;
}

export type EmailAttachment = {
  filename: string;
  content: Buffer;
};

export type SendEmailInput = {
  to: string;
  subject: string;
  text: string;
  html?: string;
  attachments?: EmailAttachment[];
  replyTo?: string;
};

export async function sendEmail(input: SendEmailInput) {
  if (!env.EMAIL_FROM) {
    throw new Error("EMAIL_FROM is not set");
  }
  const client = getClient();

  const result = await client.emails.send({
    from: env.EMAIL_FROM,
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,
    replyTo: input.replyTo,
    attachments: input.attachments?.map((a) => ({
      filename: a.filename,
      content: a.content,
    })),
  });

  if (result.error) {
    throw new Error(result.error.message ?? "Failed to send email");
  }

  return { id: result.data?.id ?? null };
}
