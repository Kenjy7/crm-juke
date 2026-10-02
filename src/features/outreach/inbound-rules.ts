// Recognising replies and bounces to outreach mail. Pure: the mailbox sync
// gathers the mail, this decides. No server-only import, so the tests can
// load it.

/** Message ids in an In-Reply-To or References header, `<…>` included. */
export function parseMessageIds(header: string | null | undefined) {
  if (!header) return [];
  return [...new Set(header.match(/<[^<>\s]+>/g) ?? [])];
}

export function headerValue(headers: readonly { name: string; value: string }[] | undefined, name: string) {
  const lower = name.toLowerCase();
  return headers?.find((h) => h.name.toLowerCase() === lower)?.value ?? null;
}

const BOUNCE_SENDER = /^(mailer-daemon|postmaster|microsoftexchange[0-9a-f]*|mail-?delivery(-?subsystem)?|bounces?|no-?reply-?bounce)\b/i;
const BOUNCE_NAME = /mail delivery|mailer-daemon|postmaster|delivery subsystem/i;
const BOUNCE_SUBJECT =
  /^(undeliverable|undelivered|onbestelbaar|niet (af)?geleverd|delivery status notification|delivery (has )?failed|mail delivery failed|returned mail|failure notice|non remis|non distribuable|unzustellbar|message not delivered)/i;

/** A delivery failure report rather than a human answer. */
export function isBounce(m: { fromEmail: string; fromName?: string | null; subject?: string | null }) {
  const local = m.fromEmail.split("@")[0] ?? "";
  const subject = (m.subject ?? "").trim();
  return BOUNCE_SENDER.test(local) || BOUNCE_NAME.test(m.fromName ?? "") || BOUNCE_SUBJECT.test(subject);
}

/**
 * Which of our recipients bounced: the Final-Recipient field when the report
 * has one, otherwise the first candidate address that appears in the text.
 */
export function findBouncedAddress(text: string, candidates: readonly string[]) {
  const lowerText = text.toLowerCase();
  const final = /final-recipient:\s*rfc822;\s*([^\s<>]+@[^\s<>]+)/i.exec(text)?.[1]?.toLowerCase();
  const wanted = candidates.map((c) => c.toLowerCase());
  if (final && wanted.includes(final)) return final;
  return wanted.find((c) => lowerText.includes(c)) ?? null;
}

// Mail providers anyone can sign up with: a shared domain says nothing about
// which business wrote.
export const FREE_MAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "hotmail.com",
  "hotmail.be",
  "outlook.com",
  "outlook.be",
  "live.com",
  "live.be",
  "msn.com",
  "yahoo.com",
  "yahoo.fr",
  "icloud.com",
  "me.com",
  "telenet.be",
  "skynet.be",
  "proximus.be",
  "scarlet.be",
  "belgacom.net",
  "pandora.be",
  "orange.be",
  "base.be",
  "gmx.com",
  "gmx.net",
  "proton.me",
  "protonmail.com",
]);

/** `https://www.Bakkerij.be/contact` → `bakkerij.be`. */
export function websiteDomain(url: string | null | undefined) {
  if (!url) return null;
  const host = url
    .trim()
    .toLowerCase()
    .replace(/^[a-z]+:\/\//, "")
    .split(/[/?#]/)[0]!
    .replace(/:\d+$/, "")
    .replace(/^www\./, "");
  return host.includes(".") ? host : null;
}

/** The sender's domain matches the business site; never for free mail. */
export function sameBusinessDomain(email: string, website: string | null | undefined) {
  const domain = email.trim().toLowerCase().split("@")[1];
  const site = websiteDomain(website);
  if (!domain || !site || FREE_MAIL_DOMAINS.has(domain)) return false;
  return domain === site || domain.endsWith(`.${site}`) || site.endsWith(`.${domain}`);
}

/** Subject without reply/forward prefixes, for comparing threads. */
export function normalizeSubject(subject: string | null | undefined) {
  let s = (subject ?? "").trim();
  const prefix = /^(re|antw|aw|sv|tr|fw|fwd|wg|réf|ref)\s*(\[\d+\])?\s*:\s*/i;
  while (prefix.test(s)) s = s.replace(prefix, "");
  return s.replace(/\s+/g, " ").toLowerCase();
}

/** A reply-like subject on one of our outreach subjects. */
export function repliesToSubject(subject: string | null | undefined, ours: readonly string[]) {
  const raw = (subject ?? "").trim();
  if (!/^(re|antw|aw|sv)\s*:/i.test(raw)) return false;
  const s = normalizeSubject(raw);
  return s.length > 0 && ours.some((o) => normalizeSubject(o) === s);
}
