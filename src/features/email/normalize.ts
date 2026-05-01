// Normalises inbound email payloads from common provider shapes
// (Postmark, Mailgun, SendGrid, Resend) into a single CRM record.

export type ParsedAddress = { email: string; name?: string };

export type NormalisedInboundEmail = {
  messageId: string | null;
  inReplyTo: string | null;
  threadKey: string | null;
  from: ParsedAddress;
  to: ParsedAddress[];
  cc: ParsedAddress[];
  subject: string | null;
  textBody: string | null;
  htmlBody: string | null;
  sentAt: Date;
  workspaceTag: string | null;
  provider: string;
};

const ADDRESS_RE = /^\s*(?:"?([^"<]+?)"?\s*)?<?([^<>\s,]+@[^<>\s,]+)>?\s*$/;

function parseAddress(raw: string): ParsedAddress | null {
  const m = ADDRESS_RE.exec(raw);
  if (!m) return null;
  const [, name, email] = m;
  if (!email) return null;
  return { email: email.toLowerCase(), name: name?.trim() || undefined };
}

function parseAddressList(raw: string | string[] | undefined): ParsedAddress[] {
  if (!raw) return [];
  const parts = Array.isArray(raw)
    ? raw
    : raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
  return parts
    .map(parseAddress)
    .filter((a): a is ParsedAddress => a !== null);
}

function asString(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

// Inboxes commonly use plus-addressing for routing: e.g. crm+ws_<id>@…
function extractWorkspaceTag(toAddresses: ParsedAddress[]): string | null {
  for (const addr of toAddresses) {
    const local = addr.email.split("@")[0];
    if (!local) continue;
    const idx = local.indexOf("+");
    if (idx > 0) return local.slice(idx + 1);
  }
  return null;
}

// Postmark: https://postmarkapp.com/developer/user-guide/inbound/parse-an-email
// Mailgun: https://documentation.mailgun.com/en/latest/api-receiving.html
// SendGrid Inbound Parse: https://docs.sendgrid.com/for-developers/parsing-email/setting-up-the-inbound-parse-webhook
// Resend Inbound: https://resend.com/docs/api-reference/inbound-emails/receive-emails
//
// We accept any of these shapes — fields not understood are ignored.
export function normaliseInbound(payload: Record<string, unknown>): NormalisedInboundEmail | null {
  const provider = providerFor(payload);

  const from =
    (typeof payload.from === "string" && parseAddress(payload.from)) ||
    (typeof payload.From === "string" && parseAddress(payload.From)) ||
    (typeof payload.sender === "string" && parseAddress(payload.sender as string)) ||
    null;

  if (!from) return null;

  const toRaw =
    (payload.to as string | string[] | undefined) ??
    (payload.To as string | string[] | undefined) ??
    (payload.recipient as string | undefined);
  const ccRaw =
    (payload.cc as string | string[] | undefined) ??
    (payload.Cc as string | string[] | undefined);

  const to = parseAddressList(toRaw);
  const cc = parseAddressList(ccRaw);

  const subject = asString(payload.subject) ?? asString(payload.Subject);
  const textBody =
    asString(payload.text) ??
    asString(payload.TextBody) ??
    asString(payload["body-plain"]);
  const htmlBody =
    asString(payload.html) ??
    asString(payload.HtmlBody) ??
    asString(payload["body-html"]);

  const messageId =
    asString(payload.messageId) ??
    asString(payload.MessageID) ??
    asString(payload["Message-Id"]) ??
    asString(payload["Message-ID"]) ??
    null;
  const inReplyTo =
    asString(payload.inReplyTo) ??
    asString(payload["In-Reply-To"]) ??
    asString(payload.InReplyTo) ??
    null;

  const sentAtRaw =
    asString(payload.date) ??
    asString(payload.Date) ??
    asString(payload.timestamp);
  const sentAt =
    sentAtRaw && !Number.isNaN(Date.parse(sentAtRaw))
      ? new Date(sentAtRaw)
      : new Date();

  return {
    provider,
    messageId,
    inReplyTo,
    threadKey: inReplyTo ?? messageId ?? null,
    from,
    to,
    cc,
    subject,
    textBody,
    htmlBody,
    sentAt,
    workspaceTag: extractWorkspaceTag(to),
  };
}

function providerFor(payload: Record<string, unknown>): string {
  if ("MessageID" in payload || "TextBody" in payload) return "postmark";
  if ("body-plain" in payload || "body-html" in payload) return "mailgun";
  if ("envelope" in payload && "html" in payload) return "sendgrid";
  if ("from" in payload && "html" in payload && "text" in payload) {
    return "resend";
  }
  return "generic";
}
