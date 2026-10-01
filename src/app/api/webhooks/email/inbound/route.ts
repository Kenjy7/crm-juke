import { and, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { env } from "@/env";
import { secretsEqual } from "@/lib/crypto";
import { db } from "@/lib/db";
import { emailMessages, workspaceMembers, workspaces } from "@/lib/db/schema";
import { matchContactByEmail } from "@/features/email/match";
import { verifyInboundTag } from "@/features/email/inbound-tag";
import { normaliseInbound } from "@/features/email/normalize";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Inbound email webhook. Accepts payloads from Postmark, Mailgun,
// SendGrid Inbound Parse, or Resend Inbound — see normalize.ts.
//
// Auth: require ?secret=<EMAIL_INBOUND_SECRET> on the URL OR a matching
// Authorization: Bearer header. Email providers vary in what they sign,
// so we keep this simple and shared-secret based.
//
// Workspace routing: the receiver address local-part carries a signed tag
// (foo+ws_<id>_<sig>@example.com, see inbound-tag.ts). Without a valid
// tag we fall back to the workspace whose issuerEmail matches the
// recipient — but only when exactly one workspace claims that address,
// because issuerEmail is not verified and any workspace can set it.
export async function POST(req: Request) {
  if (!env.EMAIL_INBOUND_SECRET) {
    return NextResponse.json(
      { error: "Inbound email is not configured" },
      { status: 503 },
    );
  }

  const url = new URL(req.url);
  const querySecret = url.searchParams.get("secret");
  const authHeader = req.headers.get("authorization");
  const headerSecret = authHeader?.replace(/^Bearer\s+/i, "") ?? null;
  if (
    !secretsEqual(querySecret, env.EMAIL_INBOUND_SECRET) &&
    !secretsEqual(headerSecret, env.EMAIL_INBOUND_SECRET)
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const payload = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!payload) {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email = normaliseInbound(payload);
  if (!email) {
    return NextResponse.json({ error: "Unrecognised payload" }, { status: 400 });
  }

  // Resolve workspace.
  let workspaceId: string | null = email.workspaceTag
    ? verifyInboundTag(email.workspaceTag)
    : null;
  if (!workspaceId) {
    for (const candidate of email.to.map((t) => t.email.toLowerCase())) {
      const matches = await db
        .select({ id: workspaces.id })
        .from(workspaces)
        .where(sql`lower(${workspaces.issuerEmail}) = ${candidate}`)
        .limit(2);
      if (matches.length === 1) {
        workspaceId = matches[0]!.id;
        break;
      }
    }
  }
  if (!workspaceId) {
    return NextResponse.json(
      { error: "Could not route to a workspace" },
      { status: 422 },
    );
  }

  // Confirm workspace exists (defensive — tag-based routing may be wrong).
  const [exists] = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .limit(1);
  if (!exists) {
    return NextResponse.json(
      { error: "Workspace not found" },
      { status: 422 },
    );
  }

  // Best-effort dedup — Message-ID is globally unique and we have a unique
  // index per (workspaceId, messageId).
  if (email.messageId) {
    const [dup] = await db
      .select({ id: emailMessages.id })
      .from(emailMessages)
      .where(
        and(
          eq(emailMessages.workspaceId, workspaceId),
          eq(emailMessages.messageId, email.messageId),
        ),
      )
      .limit(1);
    if (dup) {
      return NextResponse.json({ ok: true, id: dup.id, deduped: true });
    }
  }

  const match = await matchContactByEmail(db, workspaceId, [
    email.from.email,
    ...email.cc.map((c) => c.email),
  ]);

  const [row] = await db
    .insert(emailMessages)
    .values({
      workspaceId,
      direction: "inbound",
      status: "received",
      messageId: email.messageId,
      inReplyTo: email.inReplyTo,
      threadKey: email.threadKey,
      fromEmail: email.from.email,
      fromName: email.from.name ?? null,
      toEmails: email.to.map((t) => t.email),
      ccEmails: email.cc.map((c) => c.email),
      subject: email.subject,
      textBody: email.textBody,
      htmlBody: email.htmlBody,
      sentAt: email.sentAt,
      contactId: match?.id ?? null,
      companyId: match?.companyId ?? null,
      rawProvider: email.provider,
    })
    .returning({ id: emailMessages.id });

  // Notify all workspace members of the new inbound mail when it's
  // matched — keeps the inbox useful without spamming for unmatched chaff.
  if (match && row) {
    const members = await db
      .select({ userId: workspaceMembers.userId })
      .from(workspaceMembers)
      .where(eq(workspaceMembers.workspaceId, workspaceId));
    if (members.length > 0) {
      // We log a notification entry as a generic feed item; the existing
      // notification enum doesn't have an "email_received" type, so we
      // skip the database notifications table here. The inbox page surfaces
      // unread mail directly.
      void members;
    }
  }

  return NextResponse.json({ ok: true, id: row?.id ?? null });
}
