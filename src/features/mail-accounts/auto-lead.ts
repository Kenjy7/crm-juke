import "server-only";
import { and, eq, ilike, isNull } from "drizzle-orm";
import { fireTrigger } from "@/features/automations/engine";
import { logActivity } from "@/lib/activity";
import { db } from "@/lib/db";
import { companies, contacts, tasks, type MailAccount } from "@/lib/db/schema";

// Turns mail from an unknown sender into a lead, for mailboxes that opted
// in. The filters err on the side of skipping: a missed lead is one click
// away in Outlook, a board full of newsletters makes the feature useless.

// Automated senders, recognised by the part before the @.
const AUTOMATED_LOCAL_PART =
  /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster|bounces?|notifications?|notify|alerts?|newsletters?|news|marketing|updates?|billing|invoices?|factu(u|r)r?(en)?|receipts?|support|helpdesk|security|admin|system|automated|calendar)([+._-].*)?$/i;

// Platforms whose mail is never a prospect. Subdomains match too.
const PLATFORM_DOMAINS = [
  "microsoft.com",
  "office.com",
  "office365.com",
  "outlook.com",
  "google.com",
  "linkedin.com",
  "facebookmail.com",
  "facebook.com",
  "instagram.com",
  "github.com",
  "netlify.com",
  "supabase.io",
  "supabase.com",
  "stripe.com",
  "paypal.com",
  "apple.com",
  "amazon.com",
  "amazonses.com",
  "sendgrid.net",
  "mailchimp.com",
  "mcsv.net",
  "hubspot.com",
  "hubspotemail.net",
  "anthropic.com",
  "vercel.com",
];

// Personal mail providers: the domain says nothing about the company.
const FREE_MAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "hotmail.com",
  "hotmail.be",
  "live.com",
  "live.be",
  "outlook.com",
  "outlook.be",
  "msn.com",
  "icloud.com",
  "me.com",
  "yahoo.com",
  "yahoo.fr",
  "proton.me",
  "protonmail.com",
  "telenet.be",
  "skynet.be",
  "proximus.be",
  "scarlet.be",
]);

const domainOf = (email: string) => email.split("@")[1]?.toLowerCase() ?? "";

function isPlatformDomain(domain: string) {
  return PLATFORM_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));
}

export type LeadCandidate = {
  from: { email: string; name: string | null };
  to: string[];
  receivedAt: Date | null;
  // Outlook Focused Inbox: "other" is where newsletters and bulk mail go.
  inferenceClassification?: string | null;
};

export function isLeadCandidate(account: MailAccount, m: LeadCandidate) {
  const since = account.autoCreateLeadsSince;
  if (!since || !m.receivedAt || m.receivedAt < since) return false;
  const own = account.email.toLowerCase();
  const sender = m.from.email;
  const domain = domainOf(sender);
  if (!domain || sender === own) return false;
  // Addressed to this mailbox directly — not a cc or a mailing list.
  if (!m.to.includes(own)) return false;
  if (m.inferenceClassification?.toLowerCase() === "other") return false;
  if (domain === domainOf(own)) return false;
  if (isPlatformDomain(domain)) return false;
  if (AUTOMATED_LOCAL_PART.test(sender.split("@")[0] ?? "")) return false;
  return true;
}

function splitName(name: string | null, email: string) {
  const clean = name?.replace(/["']/g, "").trim();
  if (clean && !clean.includes("@")) {
    const [first, ...rest] = clean.split(/\s+/);
    return { firstName: first!, lastName: rest.join(" ") || null };
  }
  // No display name: "jan.peeters@…" → Jan Peeters.
  const parts = (email.split("@")[0] ?? email)
    .split(/[._-]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1));
  return {
    firstName: parts[0] ?? email,
    lastName: parts.slice(1).join(" ") || null,
  };
}

// Links the lead to a company already in the CRM whose website is on the
// sender's domain. Never creates companies from mail.
async function findCompanyByDomain(workspaceId: string, domain: string) {
  if (FREE_MAIL_DOMAINS.has(domain)) return null;
  const [row] = await db
    .select({ id: companies.id })
    .from(companies)
    .where(
      and(
        eq(companies.workspaceId, workspaceId),
        isNull(companies.deletedAt),
        ilike(companies.website, `%${domain}%`),
      ),
    )
    .limit(1);
  return row?.id ?? null;
}

function tomorrowIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export async function createLeadFromEmail(
  account: MailAccount,
  m: { from: LeadCandidate["from"]; subject: string | null },
): Promise<{ id: string; companyId: string | null } | null> {
  const { firstName, lastName } = splitName(m.from.name, m.from.email);
  const companyId = await findCompanyByDomain(
    account.workspaceId,
    domainOf(m.from.email),
  );

  const [lead] = await db
    .insert(contacts)
    .values({
      workspaceId: account.workspaceId,
      firstName,
      lastName,
      email: m.from.email,
      companyId,
      leadStatus: "new",
      leadSource: "Email",
      leadStatusChangedAt: new Date(),
    })
    .returning({ id: contacts.id });
  if (!lead) return null;

  const fullName = [firstName, lastName].filter(Boolean).join(" ");
  await db.insert(tasks).values({
    workspaceId: account.workspaceId,
    title: `Follow up lead — ${fullName}`,
    description: m.subject ? `Emailed: ${m.subject}` : null,
    dueDate: tomorrowIso(),
    contactId: lead.id,
    assigneeId: account.userId,
  });

  await logActivity(db, {
    workspaceId: account.workspaceId,
    actorId: null,
    verb: "created",
    objectType: "contact",
    objectId: lead.id,
    metadata: { name: fullName, lead: true, source: "email" },
  });
  await fireTrigger("contact_created", {
    workspaceId: account.workspaceId,
    triggeredObjectType: "contact",
    triggeredObjectId: lead.id,
    contactId: lead.id,
    companyId,
    vars: { first_name: firstName, email: m.from.email },
  });

  return { id: lead.id, companyId };
}
