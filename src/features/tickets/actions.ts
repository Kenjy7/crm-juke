"use server";

import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { emailMessages, ticketMessages, tickets } from "@/lib/db/schema";
import { orNull } from "@/lib/form-helpers";
import { createNotification } from "@/lib/notifications";
import { ActionError, workspaceActionClient } from "@/lib/safe-action";
import {
  assignTicketSchema,
  idSchema,
  setTicketPrioritySchema,
  setTicketStatusSchema,
  type TicketFormValues,
  type TicketStatus,
  ticketFormSchema,
  ticketFromEmailSchema,
  ticketMessageSchema,
  updateTicketSchema,
} from "./schemas";

type Tx = Parameters<
  Parameters<typeof workspaceActionClient.action>[0]
>[0]["ctx"]["db"];

// Tickets are numbered per workspace so people can say "#42" in a mail.
// The RLS transaction already scopes us to one workspace, so max() over
// the visible rows is the workspace's own counter.
async function nextTicketNumber(tx: Tx): Promise<number> {
  const [row] = await tx
    .select({ max: sql<number | null>`max(${tickets.number})` })
    .from(tickets);
  return Number(row?.max ?? 0) + 1;
}

// Status drives three timestamps. Reopening a resolved/closed ticket has to
// clear them again, otherwise response-time reporting counts a ticket that
// is demonstrably still running as finished.
function statusTimestamps(status: TicketStatus) {
  const now = new Date();
  return {
    status,
    resolvedAt: status === "resolved" || status === "closed" ? now : null,
    closedAt: status === "closed" ? now : null,
  };
}

function toRow(input: TicketFormValues) {
  return {
    subject: input.subject.trim(),
    description: orNull(input.description),
    priority: input.priority,
    contactId: orNull(input.contactId),
    companyId: orNull(input.companyId),
    dealId: orNull(input.dealId),
    assigneeId: orNull(input.assigneeId),
    dueDate: orNull(input.dueDate),
  };
}

async function notifyAssignee(
  tx: Tx,
  params: {
    workspaceId: string;
    actorId: string;
    assigneeId: string | null;
    ticketId: string;
    number: number;
    subject: string;
  },
) {
  // No point pinging yourself about a ticket you just picked up.
  if (!params.assigneeId || params.assigneeId === params.actorId) return;
  await createNotification(tx, {
    workspaceId: params.workspaceId,
    userId: params.assigneeId,
    type: "ticket_assigned",
    title: `Ticket #${params.number} assigned to you`,
    body: params.subject,
    link: `/tickets/${params.ticketId}`,
  });
}

export const createTicketAction = workspaceActionClient
  .inputSchema(ticketFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const row = toRow(parsedInput);
    const number = await nextTicketNumber(ctx.db);

    const [created] = await ctx.db
      .insert(tickets)
      .values({
        ...row,
        ...statusTimestamps(parsedInput.status),
        number,
        workspaceId: ctx.workspaceId,
        createdById: ctx.userId,
      })
      .returning({ id: tickets.id });

    if (!created) throw new ActionError("Failed to create ticket");

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "created",
      objectType: "ticket",
      objectId: created.id,
      metadata: { title: `#${number} ${row.subject}` },
    });

    await notifyAssignee(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      assigneeId: row.assigneeId,
      ticketId: created.id,
      number,
      subject: row.subject,
    });

    revalidatePath("/tickets");
    return { id: created.id, number };
  });

export const updateTicketAction = workspaceActionClient
  .inputSchema(updateTicketSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { id, ...rest } = parsedInput;
    const row = toRow(rest);

    const [existing] = await ctx.db
      .select({
        status: tickets.status,
        assigneeId: tickets.assigneeId,
        number: tickets.number,
        resolvedAt: tickets.resolvedAt,
        closedAt: tickets.closedAt,
      })
      .from(tickets)
      .where(and(eq(tickets.id, id), eq(tickets.workspaceId, ctx.workspaceId)))
      .limit(1);

    if (!existing) throw new ActionError("Ticket not found");

    // Only rewrite the status timestamps when the status actually moved —
    // an edit that leaves it alone shouldn't reset "resolved 3 days ago".
    const statusChange =
      existing.status === rest.status
        ? { status: rest.status }
        : statusTimestamps(rest.status);

    await ctx.db
      .update(tickets)
      .set({ ...row, ...statusChange })
      .where(and(eq(tickets.id, id), eq(tickets.workspaceId, ctx.workspaceId)));

    if (row.assigneeId !== existing.assigneeId) {
      await notifyAssignee(ctx.db, {
        workspaceId: ctx.workspaceId,
        actorId: ctx.userId,
        assigneeId: row.assigneeId,
        ticketId: id,
        number: existing.number,
        subject: row.subject,
      });
    }

    revalidatePath("/tickets");
    revalidatePath(`/tickets/${id}`);
    return { id };
  });

export const setTicketStatusAction = workspaceActionClient
  .inputSchema(setTicketStatusSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [existing] = await ctx.db
      .select({ number: tickets.number, status: tickets.status })
      .from(tickets)
      .where(
        and(
          eq(tickets.id, parsedInput.id),
          eq(tickets.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);

    if (!existing) throw new ActionError("Ticket not found");

    await ctx.db
      .update(tickets)
      .set(statusTimestamps(parsedInput.status))
      .where(
        and(
          eq(tickets.id, parsedInput.id),
          eq(tickets.workspaceId, ctx.workspaceId),
        ),
      );

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "stage_changed",
      objectType: "ticket",
      objectId: parsedInput.id,
      metadata: {
        title: `#${existing.number}`,
        from: existing.status,
        to: parsedInput.status,
      },
    });

    revalidatePath("/tickets");
    revalidatePath(`/tickets/${parsedInput.id}`);
    return { id: parsedInput.id };
  });

export const setTicketPriorityAction = workspaceActionClient
  .inputSchema(setTicketPrioritySchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .update(tickets)
      .set({ priority: parsedInput.priority })
      .where(
        and(
          eq(tickets.id, parsedInput.id),
          eq(tickets.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/tickets");
    revalidatePath(`/tickets/${parsedInput.id}`);
    return { id: parsedInput.id };
  });

export const assignTicketAction = workspaceActionClient
  .inputSchema(assignTicketSchema)
  .action(async ({ parsedInput, ctx }) => {
    const assigneeId = orNull(parsedInput.assigneeId);

    const [existing] = await ctx.db
      .select({ number: tickets.number, subject: tickets.subject })
      .from(tickets)
      .where(
        and(
          eq(tickets.id, parsedInput.id),
          eq(tickets.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);

    if (!existing) throw new ActionError("Ticket not found");

    await ctx.db
      .update(tickets)
      .set({ assigneeId })
      .where(
        and(
          eq(tickets.id, parsedInput.id),
          eq(tickets.workspaceId, ctx.workspaceId),
        ),
      );

    await notifyAssignee(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      assigneeId,
      ticketId: parsedInput.id,
      number: existing.number,
      subject: existing.subject,
    });

    revalidatePath("/tickets");
    revalidatePath(`/tickets/${parsedInput.id}`);
    return { id: parsedInput.id };
  });

export const addTicketMessageAction = workspaceActionClient
  .inputSchema(ticketMessageSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [ticket] = await ctx.db
      .select({
        id: tickets.id,
        firstRepliedAt: tickets.firstRepliedAt,
        assigneeId: tickets.assigneeId,
        number: tickets.number,
        subject: tickets.subject,
      })
      .from(tickets)
      .where(
        and(
          eq(tickets.id, parsedInput.ticketId),
          eq(tickets.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);

    if (!ticket) throw new ActionError("Ticket not found");

    await ctx.db.insert(ticketMessages).values({
      workspaceId: ctx.workspaceId,
      ticketId: ticket.id,
      kind: parsedInput.kind,
      body: parsedInput.body.trim(),
      authorId: ctx.userId,
    });

    const now = new Date();
    await ctx.db
      .update(tickets)
      .set({
        lastMessageAt: now,
        // Internal notes don't count as answering the customer.
        ...(parsedInput.kind === "reply" && !ticket.firstRepliedAt
          ? { firstRepliedAt: now }
          : {}),
      })
      .where(
        and(
          eq(tickets.id, ticket.id),
          eq(tickets.workspaceId, ctx.workspaceId),
        ),
      );

    // Keep the owner in the loop when a colleague answers their ticket.
    if (ticket.assigneeId && ticket.assigneeId !== ctx.userId) {
      await createNotification(ctx.db, {
        workspaceId: ctx.workspaceId,
        userId: ticket.assigneeId,
        type: "ticket_reply",
        title: `New ${parsedInput.kind === "note" ? "note" : "reply"} on ticket #${ticket.number}`,
        body: ticket.subject,
        link: `/tickets/${ticket.id}`,
      });
    }

    revalidatePath("/tickets");
    revalidatePath(`/tickets/${ticket.id}`);
    return { id: ticket.id };
  });

export const deleteTicketAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .delete(tickets)
      .where(
        and(
          eq(tickets.id, parsedInput.id),
          eq(tickets.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/tickets");
    return { id: parsedInput.id };
  });

// Raise a ticket straight from a message in the inbox. The mail becomes the
// ticket's opening message, and whatever the mail was already matched to
// (contact, company) carries over so the ticket lands in context.
export const createTicketFromEmailAction = workspaceActionClient
  .inputSchema(ticketFromEmailSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [existingTicket] = await ctx.db
      .select({ id: tickets.id })
      .from(tickets)
      .where(
        and(
          eq(tickets.sourceEmailId, parsedInput.emailId),
          eq(tickets.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);

    // Clicking twice shouldn't fork the conversation into two tickets.
    if (existingTicket) return { id: existingTicket.id, existed: true };

    const [email] = await ctx.db
      .select({
        id: emailMessages.id,
        subject: emailMessages.subject,
        textBody: emailMessages.textBody,
        fromEmail: emailMessages.fromEmail,
        fromName: emailMessages.fromName,
        sentAt: emailMessages.sentAt,
        contactId: emailMessages.contactId,
        companyId: emailMessages.companyId,
        dealId: emailMessages.dealId,
      })
      .from(emailMessages)
      .where(
        and(
          eq(emailMessages.id, parsedInput.emailId),
          eq(emailMessages.workspaceId, ctx.workspaceId),
        ),
      )
      .limit(1);

    if (!email) throw new ActionError("Email not found");

    const number = await nextTicketNumber(ctx.db);
    const subject = email.subject?.trim() || `Mail from ${email.fromEmail}`;

    const [created] = await ctx.db
      .insert(tickets)
      .values({
        workspaceId: ctx.workspaceId,
        number,
        subject: subject.slice(0, 200),
        contactId: email.contactId,
        companyId: email.companyId,
        dealId: email.dealId,
        sourceEmailId: email.id,
        createdById: ctx.userId,
        lastMessageAt: email.sentAt,
      })
      .returning({ id: tickets.id });

    if (!created) throw new ActionError("Failed to create ticket");

    const body =
      email.textBody?.trim() ||
      `(No text body — see the original mail from ${email.fromEmail}.)`;

    await ctx.db.insert(ticketMessages).values({
      workspaceId: ctx.workspaceId,
      ticketId: created.id,
      kind: "reply",
      body,
      authorContactId: email.contactId,
      emailMessageId: email.id,
      createdAt: email.sentAt,
    });

    await logActivity(ctx.db, {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      verb: "created",
      objectType: "ticket",
      objectId: created.id,
      metadata: { title: `#${number} ${subject}`, source: "email" },
    });

    revalidatePath("/tickets");
    revalidatePath("/inbox");
    return { id: created.id, existed: false };
  });
