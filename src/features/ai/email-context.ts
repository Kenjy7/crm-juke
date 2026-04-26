import "server-only";
import { and, desc, eq, isNull, or, type SQL } from "drizzle-orm";
import {
  activities,
  companies,
  contacts,
  deals,
  notes,
} from "@/lib/db/schema";
import { describeActivity } from "@/features/activity/utils";
import { COUNTRY_NAMES } from "@/lib/countries";
import type { withRLS } from "@/lib/db";
import { formatCents, formatDateString } from "@/lib/format";

type Tx = Parameters<Parameters<typeof withRLS>[1]>[0];

export type EmailContextInput = {
  contactId: string | null;
  dealId: string | null;
  companyId: string | null;
};

export type EmailContext = {
  found: boolean;
  text: string;
  recipientName: string | null;
  recipientEmail: string | null;
};

export async function buildEmailContext(
  tx: Tx,
  workspaceId: string,
  input: EmailContextInput,
): Promise<EmailContext> {
  const lines: string[] = [];
  let recipientName: string | null = null;
  let recipientEmail: string | null = null;

  let contact: typeof contacts.$inferSelect | null = null;
  let company: typeof companies.$inferSelect | null = null;
  let deal: typeof deals.$inferSelect | null = null;

  if (input.contactId) {
    const [row] = await tx
      .select()
      .from(contacts)
      .where(
        and(
          eq(contacts.id, input.contactId),
          eq(contacts.workspaceId, workspaceId),
          isNull(contacts.deletedAt),
        ),
      )
      .limit(1);
    contact = row ?? null;
  }

  if (input.companyId) {
    const [row] = await tx
      .select()
      .from(companies)
      .where(
        and(
          eq(companies.id, input.companyId),
          eq(companies.workspaceId, workspaceId),
          isNull(companies.deletedAt),
        ),
      )
      .limit(1);
    company = row ?? null;
  } else if (contact?.companyId) {
    const [row] = await tx
      .select()
      .from(companies)
      .where(
        and(
          eq(companies.id, contact.companyId),
          isNull(companies.deletedAt),
        ),
      )
      .limit(1);
    company = row ?? null;
  }

  if (input.dealId) {
    const [row] = await tx
      .select()
      .from(deals)
      .where(
        and(
          eq(deals.id, input.dealId),
          eq(deals.workspaceId, workspaceId),
          isNull(deals.deletedAt),
        ),
      )
      .limit(1);
    deal = row ?? null;
  }

  if (contact) {
    recipientName = [contact.firstName, contact.lastName]
      .filter(Boolean)
      .join(" ") || null;
    recipientEmail = contact.email;
    lines.push(`Recipient: ${recipientName ?? "—"}${contact.role ? ` (${contact.role})` : ""}`);
    if (contact.email) lines.push(`Email: ${contact.email}`);
  }

  if (company) {
    lines.push(`Company: ${company.name}`);
    if (company.country) {
      lines.push(
        `Country: ${COUNTRY_NAMES[company.country] ?? company.country}`,
      );
    }
    if (company.industry) lines.push(`Industry: ${company.industry}`);
  }

  if (deal) {
    lines.push(
      `Deal: ${deal.title} — stage ${deal.stage} — ${formatCents(deal.valueCents, deal.currency)}`,
    );
    if (deal.expectedCloseDate) {
      lines.push(`Expected close: ${formatDateString(deal.expectedCloseDate)}`);
    }
  }

  // Pull the most recent notes across whichever object types apply.
  const noteSources: SQL<unknown>[] = [];
  if (contact) noteSources.push(eq(notes.contactId, contact.id));
  if (deal) noteSources.push(eq(notes.dealId, deal.id));
  if (company) noteSources.push(eq(notes.companyId, company.id));

  if (noteSources.length > 0) {
    const where =
      noteSources.length === 1 ? noteSources[0] : or(...noteSources);
    const noteRows = await tx
      .select()
      .from(notes)
      .where(where)
      .orderBy(desc(notes.createdAt))
      .limit(10);
    if (noteRows.length > 0) {
      lines.push("");
      lines.push("Recent notes (most recent first):");
      for (const n of noteRows) {
        lines.push(
          `- ${n.createdAt.toISOString().slice(0, 10)}: ${n.content.replace(/\n/g, " ")}`,
        );
      }
    }
  }

  // Activity from the most-specific object (deal > contact > company).
  const activityScope =
    deal !== null
      ? { type: "deal" as const, id: deal.id }
      : contact !== null
        ? { type: "contact" as const, id: contact.id }
        : company !== null
          ? { type: "company" as const, id: company.id }
          : null;

  if (activityScope) {
    const activityRows = await tx
      .select()
      .from(activities)
      .where(
        and(
          eq(activities.objectType, activityScope.type),
          eq(activities.objectId, activityScope.id),
        ),
      )
      .orderBy(desc(activities.createdAt))
      .limit(10);

    if (activityRows.length > 0) {
      lines.push("");
      lines.push("Recent activity:");
      for (const a of activityRows) {
        const desc = describeActivity(a);
        lines.push(
          `- ${a.createdAt.toISOString().slice(0, 10)}: ${desc.text}`,
        );
      }
    }
  }

  return {
    found: lines.length > 0,
    text: lines.join("\n"),
    recipientName,
    recipientEmail,
  };
}
