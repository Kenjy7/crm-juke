import "server-only";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  companies,
  contacts,
  emailMessages,
  outreach,
  outreachExclusions,
  outreachMessages,
} from "@/lib/db/schema";
import { graphFetch } from "@/features/mail-accounts/microsoft";
import { classifyReply } from "./classify";
import { markReplied } from "./follow-up";
import { recordReceivedMail } from "./messages";
import {
  findBouncedAddress,
  FREE_MAIL_DOMAINS,
  headerValue,
  isBounce,
  parseMessageIds,
  repliesToSubject,
  sameBusinessDomain,
} from "./inbound-rules";
import { domainOf } from "./send-rules";

// Mail coming in through the mailbox sync, seen from outreach: an answer to
// one of our mails, a bounce, or something that looks like an answer we
// can't place. Runs with the service-role db, like the sync; every query is
// scoped by workspaceId.

export type InboundMail = {
  workspaceId: string;
  graphId: string;
  internetMessageId: string;
  conversationId: string | null;
  fromEmail: string;
  fromName: string | null;
  subject: string | null;
  text: string;
  receivedAt: Date;
};

type Candidate = {
  id: string;
  contactId: string | null;
  companyId: string | null;
  recipientEmail: string | null;
  firstSubject: string | null;
  website: string | null;
};

export type OutreachInbound =
  // Already handled on an earlier sync (the delta returns a mail again when
  // its read state changes).
  | { kind: "seen"; contactId: string | null }
  | { kind: "reply"; outreach: Candidate; via: "headers" | "address" | "domain" }
  | { kind: "bounce"; outreach: Candidate; address: string }
  | { kind: "unmatched" };

async function loadCandidates(workspaceId: string): Promise<Candidate[]> {
  return db
    .select({
      id: outreach.id,
      contactId: outreach.contactId,
      companyId: contacts.companyId,
      recipientEmail: outreach.recipientEmail,
      firstSubject: outreach.firstSubject,
      website: companies.website,
    })
    .from(outreach)
    .leftJoin(contacts, eq(contacts.id, outreach.contactId))
    .leftJoin(companies, eq(companies.id, contacts.companyId))
    .where(and(eq(outreach.workspaceId, workspaceId), isNotNull(outreach.firstSentAt)))
    .orderBy(desc(outreach.firstSentAt));
}

async function fetchReplyIds(accessToken: string, graphId: string) {
  try {
    const res = await graphFetch<{ internetMessageHeaders?: { name: string; value: string }[] }>(
      accessToken,
      `/me/messages/${encodeURIComponent(graphId)}?$select=internetMessageHeaders`,
    );
    const h = res.internetMessageHeaders;
    return [...parseMessageIds(headerValue(h, "In-Reply-To")), ...parseMessageIds(headerValue(h, "References"))];
  } catch (e) {
    // Headers are a bonus: the conversation and the address still match.
    console.warn("[outreach] could not read headers", { graphId, error: e instanceof Error ? e.message : e });
    return [];
  }
}

/** The outreach whose sent mail this one refers to, through headers or thread. */
async function byThread(m: InboundMail, ids: string[], byId: Map<string, Candidate>) {
  if (ids.length > 0) {
    const [hit] = await db
      .select({ outreachId: outreachMessages.outreachId })
      .from(outreachMessages)
      .where(
        and(
          eq(outreachMessages.workspaceId, m.workspaceId),
          eq(outreachMessages.direction, "out"),
          inArray(outreachMessages.messageId, ids),
        ),
      )
      .limit(1);
    const o = hit?.outreachId ? byId.get(hit.outreachId) : undefined;
    if (o) return o;
  }
  if (m.conversationId) {
    const [hit] = await db
      .select({ outreachId: outreachMessages.outreachId })
      .from(outreachMessages)
      .innerJoin(emailMessages, eq(emailMessages.id, outreachMessages.emailMessageId))
      .where(
        and(
          eq(outreachMessages.workspaceId, m.workspaceId),
          eq(outreachMessages.direction, "out"),
          eq(emailMessages.threadKey, m.conversationId),
        ),
      )
      .limit(1);
    const o = hit?.outreachId ? byId.get(hit.outreachId) : undefined;
    if (o) return o;
  }
  return null;
}

/**
 * Places an incoming mail, in the order of the spec: the In-Reply-To and
 * References headers (or the Outlook thread), then the sender's address,
 * then the sender's domain against the business site. Returns null when it
 * has nothing to do with outreach.
 */
export async function classifyInbound(accessToken: string, m: InboundMail): Promise<OutreachInbound | null> {
  const [seen] = await db
    .select({ contactId: outreachMessages.contactId })
    .from(outreachMessages)
    .where(
      and(eq(outreachMessages.workspaceId, m.workspaceId), eq(outreachMessages.messageId, m.internetMessageId)),
    )
    .limit(1);
  if (seen) return { kind: "seen", contactId: seen.contactId };

  const candidates = await loadCandidates(m.workspaceId);
  if (candidates.length === 0) return null;
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const ids = await fetchReplyIds(accessToken, m.graphId);
  const from = m.fromEmail.toLowerCase();

  if (isBounce({ fromEmail: from, fromName: m.fromName, subject: m.subject })) {
    const recipients = candidates.map((c) => c.recipientEmail).filter((e): e is string => Boolean(e));
    const threaded = await byThread(m, ids, byId);
    const address = threaded?.recipientEmail?.toLowerCase() ?? findBouncedAddress(m.text, recipients);
    const o = threaded ?? candidates.find((c) => c.recipientEmail?.toLowerCase() === address);
    return o && address ? { kind: "bounce", outreach: o, address } : null;
  }

  const threaded = await byThread(m, ids, byId);
  if (threaded) return { kind: "reply", outreach: threaded, via: "headers" };

  const byAddress = candidates.find((c) => c.recipientEmail?.toLowerCase() === from);
  if (byAddress) return { kind: "reply", outreach: byAddress, via: "address" };
  const [lead] = await db
    .select({ id: contacts.id })
    .from(contacts)
    .where(and(eq(contacts.workspaceId, m.workspaceId), eq(contacts.email, from)))
    .limit(1);
  const byLead = lead ? candidates.find((c) => c.contactId === lead.id) : undefined;
  if (byLead) return { kind: "reply", outreach: byLead, via: "address" };

  const domain = domainOf(from);
  if (domain && !FREE_MAIL_DOMAINS.has(domain)) {
    const byDomain = candidates.find(
      (c) => sameBusinessDomain(from, c.website) || (c.recipientEmail && domainOf(c.recipientEmail) === domain),
    );
    if (byDomain) return { kind: "reply", outreach: byDomain, via: "domain" };
  }

  const subjects = candidates.map((c) => c.firstSubject).filter((s): s is string => Boolean(s));
  if (repliesToSubject(m.subject, subjects)) return { kind: "unmatched" };
  return null;
}

/**
 * An answer to our mail: into the history, the sequence pauses, and the AI
 * sorts it (phase 4). `userId` is the mailbox owner, for the notification
 * and any task the sorting creates.
 */
export async function recordReply(
  workspaceId: string,
  o: Candidate,
  emailMessage: { id: string; sentAt: Date },
  userId: string,
) {
  const [row] = await db
    .select({ status: outreach.status, sequenceStatus: outreach.sequenceStatus })
    .from(outreach)
    .where(eq(outreach.id, o.id))
    .limit(1);
  if (row && ["sent", "queued", "draft_ready"].includes(row.status) && row.sequenceStatus === "active") {
    await markReplied(db, { id: o.id, workspaceId, contactId: o.contactId }, emailMessage);
    await classifyReply({ workspaceId, outreachId: o.id, emailMessageId: emailMessage.id, userId });
  } else {
    // A later message in a conversation that's already past the sequence:
    // only the history.
    await recordReceivedMail(db, { workspaceId, contactId: o.contactId, outreachId: o.id, emailMessageId: emailMessage.id });
  }
  console.info("[outreach] reply", { outreachId: o.id, emailMessageId: emailMessage.id });
}

/**
 * A bounce: the address goes on the exclusion list (check 1 then always
 * blocks it), the sequence stops and the report lands in the history.
 */
export async function recordBounce(m: InboundMail, o: Candidate, address: string) {
  await db
    .insert(outreachExclusions)
    .values({ workspaceId: m.workspaceId, value: address, reason: "bounce", note: m.subject?.slice(0, 200) ?? null })
    .onConflictDoUpdate({
      target: [outreachExclusions.workspaceId, outreachExclusions.value],
      set: { reason: "bounce" },
    });
  await db
    .update(outreachMessages)
    .set({ status: "failed", error: "The address bounced." })
    .where(and(eq(outreachMessages.outreachId, o.id), eq(outreachMessages.status, "approved")));
  await db
    .update(outreach)
    .set({ status: "blocked", sequenceStatus: "stopped", nextActionAt: null, nextActionType: null })
    .where(eq(outreach.id, o.id));
  await db
    .insert(outreachMessages)
    .values({
      workspaceId: m.workspaceId,
      contactId: o.contactId,
      outreachId: o.id,
      direction: "in",
      channel: "email",
      status: "received",
      category: "bounce",
      subject: m.subject,
      body: m.text.slice(0, 4000),
      messageId: m.internetMessageId,
      sentAt: m.receivedAt,
    })
    .onConflictDoNothing();
  console.info("[outreach] bounce", { outreachId: o.id, address });
}

/** Looks like an answer to outreach, but we can't tell whose: you assign it. */
export async function recordUnmatched(workspaceId: string, emailMessageId: string) {
  const [mail] = await db
    .select({
      subject: emailMessages.subject,
      textBody: emailMessages.textBody,
      messageId: emailMessages.messageId,
      inReplyTo: emailMessages.inReplyTo,
      sentAt: emailMessages.sentAt,
    })
    .from(emailMessages)
    .where(eq(emailMessages.id, emailMessageId))
    .limit(1);
  if (!mail) return;
  await db
    .insert(outreachMessages)
    .values({
      workspaceId,
      direction: "in",
      channel: "email",
      status: "received",
      category: "unmatched",
      subject: mail.subject,
      body: mail.textBody,
      messageId: mail.messageId,
      inReplyTo: mail.inReplyTo,
      sentAt: mail.sentAt,
      emailMessageId,
    })
    .onConflictDoNothing();
  console.info("[outreach] unmatched reply", { emailMessageId });
}
