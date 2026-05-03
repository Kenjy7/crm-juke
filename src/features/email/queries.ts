import "server-only";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { companies, contacts, emailMessages } from "@/lib/db/schema";

export async function listInboxMessages(opts: { unreadOnly?: boolean } = {}) {
  const user = await requireUser();
  return withRLS(user.id, (tx) => {
    const conditions = [];
    if (opts.unreadOnly) {
      conditions.push(eq(emailMessages.direction, "inbound"));
      conditions.push(isNull(emailMessages.readAt));
    }
    return tx
      .select({
        id: emailMessages.id,
        direction: emailMessages.direction,
        subject: emailMessages.subject,
        fromEmail: emailMessages.fromEmail,
        fromName: emailMessages.fromName,
        toEmails: emailMessages.toEmails,
        sentAt: emailMessages.sentAt,
        readAt: emailMessages.readAt,
        contactId: emailMessages.contactId,
        contactFirstName: contacts.firstName,
        contactLastName: contacts.lastName,
        companyId: emailMessages.companyId,
        companyName: companies.name,
        textBody: emailMessages.textBody,
      })
      .from(emailMessages)
      .leftJoin(contacts, eq(contacts.id, emailMessages.contactId))
      .leftJoin(companies, eq(companies.id, emailMessages.companyId))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(emailMessages.sentAt))
      .limit(200);
  });
}

export async function listEmailsForContact(contactId: string) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(emailMessages)
      .where(eq(emailMessages.contactId, contactId))
      .orderBy(desc(emailMessages.sentAt))
      .limit(100),
  );
}

export async function countUnreadInbox() {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [row] = await tx
      .select({ value: count() })
      .from(emailMessages)
      .where(
        and(
          eq(emailMessages.direction, "inbound"),
          isNull(emailMessages.readAt),
        ),
      );
    return row?.value ?? 0;
  });
}
