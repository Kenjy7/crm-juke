"use server";

import { and, eq, isNull } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { contacts, emailMessages } from "@/lib/db/schema";
import { canSendEmail, sendAsUser } from "@/features/mail-accounts/send";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";

const sendComposedSchema = z.object({
  contactId: z.uuid().optional(),
  companyId: z.uuid().optional(),
  dealId: z.uuid().optional(),
  to: z.email(),
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(20_000),
  inReplyTo: z.string().optional(),
});

export const sendComposedEmailAction = workspaceActionClient
  .inputSchema(sendComposedSchema)
  .action(async ({ parsedInput, ctx }) => {
    const sender = { userId: ctx.userId, workspaceId: ctx.workspaceId };
    if (!(await canSendEmail(sender))) {
      throw new ActionError(
        "Email is not set up. Connect your mailbox in Settings → Email.",
      );
    }

    let contactId: string | null = parsedInput.contactId ?? null;
    let companyId: string | null = parsedInput.companyId ?? null;

    if (!contactId) {
      const [contact] = await ctx.db
        .select({ id: contacts.id, companyId: contacts.companyId })
        .from(contacts)
        .where(
          and(
            eq(contacts.workspaceId, ctx.workspaceId),
            eq(contacts.email, parsedInput.to.toLowerCase()),
            isNull(contacts.deletedAt),
          ),
        )
        .limit(1);
      if (contact) {
        contactId = contact.id;
        companyId = companyId ?? contact.companyId ?? null;
      }
    }

    let result;
    try {
      result = await sendAsUser(sender, {
        to: parsedInput.to,
        subject: parsedInput.subject,
        text: parsedInput.body,
      });
    } catch (e) {
      const message = e instanceof Error ? e.message : "Send failed";

      const [errRow] = await ctx.db
        .insert(emailMessages)
        .values({
          workspaceId: ctx.workspaceId,
          direction: "outbound",
          status: "failed",
          fromEmail: "system",
          toEmails: [parsedInput.to.toLowerCase()],
          subject: parsedInput.subject,
          textBody: parsedInput.body,
          contactId,
          companyId,
          dealId: parsedInput.dealId ?? null,
          userId: ctx.userId,
          inReplyTo: parsedInput.inReplyTo ?? null,
          threadKey: parsedInput.inReplyTo ?? null,
          error: message.slice(0, 500),
        })
        .returning({ id: emailMessages.id });
      void errRow;

      throw new ActionError(message);
    }

    const [row] = await ctx.db
      .insert(emailMessages)
      .values({
        workspaceId: ctx.workspaceId,
        direction: "outbound",
        status: "sent",
        messageId: result.messageId,
        fromEmail: result.fromEmail,
        mailAccountId: result.mailAccountId,
        toEmails: [parsedInput.to.toLowerCase()],
        subject: parsedInput.subject,
        textBody: parsedInput.body,
        contactId,
        companyId,
        dealId: parsedInput.dealId ?? null,
        userId: ctx.userId,
        inReplyTo: parsedInput.inReplyTo ?? null,
        threadKey: parsedInput.inReplyTo ?? result.threadKey ?? null,
      })
      .returning({ id: emailMessages.id });

    if (contactId) {
      await logActivity(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        verb: "updated",
        objectType: "contact",
        objectId: contactId,
        metadata: {
          email_subject: parsedInput.subject,
          email_to: parsedInput.to,
        },
      });
      revalidatePath(`/contacts/${contactId}`);
    }
    revalidatePath("/inbox");
    return { id: row?.id ?? null };
  });

export const markEmailReadAction = workspaceActionClient
  .inputSchema(z.object({ id: z.uuid() }))
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .update(emailMessages)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(emailMessages.id, parsedInput.id),
          eq(emailMessages.workspaceId, ctx.workspaceId),
        ),
      );
    revalidatePath("/inbox");
    return { id: parsedInput.id };
  });

export const markAllEmailsReadAction = workspaceActionClient
  .inputSchema(z.object({}))
  .action(async ({ ctx }) => {
    await ctx.db
      .update(emailMessages)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(emailMessages.workspaceId, ctx.workspaceId),
          eq(emailMessages.direction, "inbound"),
          isNull(emailMessages.readAt),
        ),
      );
    revalidatePath("/inbox");
    return { ok: true };
  });
