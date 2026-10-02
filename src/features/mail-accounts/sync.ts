import "server-only";
import { and, eq, getTableColumns, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import {
  contacts,
  emailMessages,
  mailAccounts,
  workspaceMembers,
  type MailAccount,
} from "@/lib/db/schema";
import { matchContactByEmail } from "@/features/email/match";
import {
  classifyInbound,
  recordBounce,
  recordReply,
  recordUnmatched,
  type InboundMail,
} from "@/features/outreach/inbound";
import { createLeadFromEmail, isLeadCandidate } from "./auto-lead";
import { getAccessToken, graphFetch, MicrosoftAuthError } from "./microsoft";

// Pulls Inbox + Sent Items through Graph delta queries and stores every
// message that involves a known contact. Mail with strangers stays in
// Outlook only — the CRM is not a second mail client — unless the mailbox
// opted into autoCreateLeadsSince, in which case a likely prospect writing in
// becomes a new lead (see auto-lead.ts). Incoming mail is first offered to
// outreach (features/outreach/inbound.ts): answers to outreach mail are
// linked even from an unknown address, bounces stop the sequence, and an
// answer we can't place lands on the "unmatched" list.
//
// Runs with the service-role db (cron has no user); every write is scoped
// by the account's workspaceId explicitly.

const INITIAL_LOOKBACK_DAYS = 30;
const PAGE_SIZE = 50;
// Bounds one run (~200 messages per folder) to stay inside function time
// limits. An unfinished round keeps its nextLink and resumes next run.
const MAX_PAGES_PER_FOLDER = 4;

const SELECT = [
  "id",
  "internetMessageId",
  "conversationId",
  "subject",
  "from",
  "toRecipients",
  "ccRecipients",
  "receivedDateTime",
  "sentDateTime",
  "isRead",
  "isDraft",
  "inferenceClassification",
  "body",
].join(",");

type GraphAddress = { emailAddress?: { address?: string; name?: string } };

type GraphMessage = {
  id: string;
  "@removed"?: unknown;
  internetMessageId?: string | null;
  conversationId?: string | null;
  subject?: string | null;
  from?: GraphAddress | null;
  toRecipients?: GraphAddress[];
  ccRecipients?: GraphAddress[];
  receivedDateTime?: string | null;
  sentDateTime?: string | null;
  isRead?: boolean;
  isDraft?: boolean;
  inferenceClassification?: string | null;
  body?: { contentType?: string; content?: string } | null;
};

type DeltaPage = {
  value: GraphMessage[];
  "@odata.nextLink"?: string;
  "@odata.deltaLink"?: string;
};

type Folder = {
  name: "inbox" | "sentitems";
  direction: "inbound" | "outbound";
  linkColumn: "inboxSyncLink" | "sentSyncLink";
};

const FOLDERS: Folder[] = [
  { name: "inbox", direction: "inbound", linkColumn: "inboxSyncLink" },
  { name: "sentitems", direction: "outbound", linkColumn: "sentSyncLink" },
];

function initialDeltaUrl(folder: Folder["name"]) {
  const since = new Date(
    Date.now() - INITIAL_LOOKBACK_DAYS * 24 * 60 * 60 * 1000,
  ).toISOString();
  const params = new URLSearchParams({
    $select: SELECT,
    $filter: `receivedDateTime ge ${since}`,
  });
  return `/me/mailFolders/${folder}/messages/delta?${params.toString()}`;
}

function addr(a: GraphAddress | null | undefined) {
  const email = a?.emailAddress?.address?.trim().toLowerCase();
  return email ? { email, name: a?.emailAddress?.name ?? null } : null;
}

function htmlToText(html: string) {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function storeMessage(
  account: MailAccount,
  accessToken: string,
  folder: Folder,
  m: GraphMessage,
): Promise<boolean> {
  if (m["@removed"] || m.isDraft || !m.internetMessageId) return false;

  const from = addr(m.from);
  const to = (m.toRecipients ?? []).map(addr).filter((a) => a !== null);
  const cc = (m.ccRecipients ?? []).map(addr).filter((a) => a !== null);
  if (!from) return false;

  // Who is the "other side"? For received mail the sender first, for sent
  // mail the recipients. Never match on our own address.
  const own = account.email.toLowerCase();
  const candidates = (
    folder.direction === "inbound"
      ? [from, ...cc, ...to]
      : [...to, ...cc]
  )
    .map((a) => a.email)
    .filter((e) => e !== own);

  const isHtml = m.body?.contentType?.toLowerCase() === "html";
  const content = m.body?.content ?? "";
  const textBody = isHtml ? htmlToText(content) : content;
  const sentAt = new Date(
    (folder.direction === "inbound" ? m.receivedDateTime : m.sentDateTime) ??
      m.receivedDateTime ??
      Date.now(),
  );

  const inbound: InboundMail | null =
    folder.direction === "inbound" && from.email !== own
      ? {
          workspaceId: account.workspaceId,
          graphId: m.id,
          internetMessageId: m.internetMessageId,
          conversationId: m.conversationId ?? null,
          fromEmail: from.email,
          fromName: from.name,
          subject: m.subject ?? null,
          text: textBody,
          receivedAt: sentAt,
        }
      : null;
  const outreachHit = inbound ? await classifyInbound(accessToken, inbound) : null;
  if (outreachHit?.kind === "bounce" && inbound) {
    // A delivery report, not a conversation: only outreach keeps it.
    await recordBounce(inbound, outreachHit.outreach, outreachHit.address);
    return false;
  }

  let match =
    outreachHit?.kind === "reply" && outreachHit.outreach.contactId
      ? { id: outreachHit.outreach.contactId, companyId: outreachHit.outreach.companyId }
      : outreachHit?.kind === "seen" && outreachHit.contactId
        ? await matchContactById(account.workspaceId, outreachHit.contactId)
        : await matchContactByEmail(db, account.workspaceId, candidates);
  if (
    !match &&
    folder.direction === "inbound" &&
    isLeadCandidate(account, {
      from,
      to: to.map((a) => a.email),
      receivedAt: m.receivedDateTime ? new Date(m.receivedDateTime) : null,
      inferenceClassification: m.inferenceClassification,
    })
  ) {
    match = await createLeadFromEmail(account, {
      from,
      subject: m.subject ?? null,
    });
  }
  // An unplaced answer to outreach is kept without a contact, for you to
  // assign; anything else from a stranger stays in Outlook only.
  const unmatched = outreachHit?.kind === "unmatched" || (outreachHit?.kind === "seen" && !outreachHit.contactId);
  if (!match && !unmatched) return false;

  const readAt =
    folder.direction === "inbound" && m.isRead ? new Date() : null;

  const rows = await db
    .insert(emailMessages)
    .values({
      workspaceId: account.workspaceId,
      direction: folder.direction,
      status: folder.direction === "inbound" ? "received" : "sent",
      messageId: m.internetMessageId,
      threadKey: m.conversationId ?? null,
      fromEmail: from.email,
      fromName: from.name,
      toEmails: to.map((a) => a.email),
      ccEmails: cc.map((a) => a.email),
      subject: m.subject ?? null,
      textBody,
      htmlBody: isHtml ? content : null,
      sentAt,
      contactId: match?.id ?? null,
      companyId: match?.companyId ?? null,
      userId: folder.direction === "outbound" ? account.userId : null,
      readAt: folder.direction === "inbound" ? readAt : null,
      mailAccountId: account.id,
      externalId: m.id,
      rawProvider: "microsoft",
    })
    .onConflictDoUpdate({
      target: [emailMessages.workspaceId, emailMessages.messageId],
      // Already stored (sent from the CRM, or synced before): link it to
      // the mailbox copy and mirror Outlook's read state.
      set: {
        mailAccountId: account.id,
        externalId: m.id,
        threadKey: sql`coalesce(${emailMessages.threadKey}, excluded.thread_key)`,
        ...(folder.direction === "inbound"
          ? {
              readAt: m.isRead
                ? sql`coalesce(${emailMessages.readAt}, now())`
                : null,
            }
          : {}),
      },
    })
    .returning({ id: emailMessages.id });

  const stored = rows[0];
  if (stored && outreachHit?.kind === "reply") {
    await recordReply(account.workspaceId, outreachHit.outreach, { id: stored.id, sentAt }, account.userId);
  } else if (stored && outreachHit?.kind === "unmatched") {
    await recordUnmatched(account.workspaceId, stored.id);
  }
  return true;
}

async function matchContactById(workspaceId: string, contactId: string) {
  const [row] = await db
    .select({ id: contacts.id, companyId: contacts.companyId })
    .from(contacts)
    .where(and(eq(contacts.workspaceId, workspaceId), eq(contacts.id, contactId)))
    .limit(1);
  return row ?? null;
}

async function syncFolder(
  account: MailAccount,
  accessToken: string,
  folder: Folder,
): Promise<number> {
  let url = account[folder.linkColumn] ?? initialDeltaUrl(folder.name);
  let stored = 0;

  for (let page = 0; page < MAX_PAGES_PER_FOLDER; page++) {
    const res = await graphFetch<DeltaPage>(accessToken, url, {
      prefer: [
        `odata.maxpagesize=${PAGE_SIZE}`,
        'outlook.body-content-type="text"',
      ],
    });
    for (const m of res.value) {
      if (await storeMessage(account, accessToken, folder, m)) stored++;
    }

    const next = res["@odata.nextLink"] ?? res["@odata.deltaLink"];
    if (next) {
      url = next;
      await db
        .update(mailAccounts)
        .set({ [folder.linkColumn]: next })
        .where(eq(mailAccounts.id, account.id));
    }
    if (!res["@odata.nextLink"]) break;
  }
  return stored;
}

export type SyncResult = { stored: number; error?: string };

export async function syncMailAccount(account: MailAccount): Promise<SyncResult> {
  try {
    const accessToken = await getAccessToken(account);
    let stored = 0;
    for (const folder of FOLDERS) {
      stored += await syncFolder(account, accessToken, folder);
    }
    await db
      .update(mailAccounts)
      .set({ lastSyncedAt: new Date(), lastError: null })
      .where(eq(mailAccounts.id, account.id));
    return { stored };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Sync failed";
    // A delta link can expire (Graph returns 410) — restart from scratch.
    const reset = message.includes("Graph 410")
      ? { inboxSyncLink: null, sentSyncLink: null }
      : {};
    // A rejected refresh token means the user must connect again.
    const lastError =
      e instanceof MicrosoftAuthError ? `Reconnect needed: ${message}` : message;
    await db
      .update(mailAccounts)
      .set({ ...reset, lastError: lastError.slice(0, 500) })
      .where(eq(mailAccounts.id, account.id));
    return { stored: 0, error: message };
  }
}

export async function syncAllMailAccounts() {
  // Only mailboxes whose owner is still a member of that workspace: a
  // removed teammate's mail must stop flowing in.
  const accounts = await db
    .select(getTableColumns(mailAccounts))
    .from(mailAccounts)
    .innerJoin(
      workspaceMembers,
      and(
        eq(workspaceMembers.workspaceId, mailAccounts.workspaceId),
        eq(workspaceMembers.userId, mailAccounts.userId),
      ),
    );
  const results = [];
  for (const account of accounts) {
    results.push({ id: account.id, ...(await syncMailAccount(account)) });
  }
  return results;
}
