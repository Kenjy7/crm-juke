import "server-only";
import { and, asc, desc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { requireUser, requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import {
  companies,
  contacts,
  leadForms,
  leadSubmissions,
} from "@/lib/db/schema";
import { getOutreachSummaries } from "@/features/outreach/messages";
import type { LeadStatus } from "./schemas";

/**
 * Leads are contacts with a non-null `leadStatus` — everyone who entered
 * through a form or was added as a prospect. Plain contacts (status NULL)
 * never show up here.
 */
export async function listLeads(
  opts: { status?: LeadStatus; source?: string; formId?: string } = {},
) {
  const { userId, workspaceId } = await requireWorkspace();
  return withRLS(userId, async (tx) => {
    const filters = [isNull(contacts.deletedAt), isNotNull(contacts.leadStatus)];
    if (opts.status) filters.push(eq(contacts.leadStatus, opts.status));
    if (opts.source) filters.push(eq(contacts.leadSource, opts.source));
    if (opts.formId) filters.push(eq(contacts.leadFormId, opts.formId));

    const rows = await tx
      .select({
        contact: contacts,
        companyName: companies.name,
        formName: leadForms.name,
      })
      .from(contacts)
      .leftJoin(companies, eq(companies.id, contacts.companyId))
      .leftJoin(leadForms, eq(leadForms.id, contacts.leadFormId))
      .where(and(...filters))
      .orderBy(desc(contacts.createdAt));

    // What the lead actually filled in (the message especially) only lives
    // on the submission, so attach the latest one to each row.
    const ids = rows.map((r) => r.contact.id);
    const submissions = ids.length
      ? await tx
          .select({
            contactId: leadSubmissions.contactId,
            payload: leadSubmissions.payload,
          })
          .from(leadSubmissions)
          .where(
            and(
              inArray(leadSubmissions.contactId, ids),
              eq(leadSubmissions.status, "processed"),
            ),
          )
          .orderBy(desc(leadSubmissions.createdAt))
      : [];

    const byContact = new Map<string, Record<string, string>>();
    for (const s of submissions) {
      if (s.contactId && !byContact.has(s.contactId)) {
        byContact.set(s.contactId, s.payload);
      }
    }

    // Mail counter and next step, for the "2/3 · next 8 Oct" badge.
    const outreach = await getOutreachSummaries(tx, workspaceId, ids);

    return rows.map((r) => ({
      ...r,
      submission: byContact.get(r.contact.id) ?? null,
      outreach: outreach.get(r.contact.id) ?? null,
    }));
  });
}

export type LeadListItem = Awaited<ReturnType<typeof listLeads>>[number];

/** Counts per status, for the filter tabs. Missing statuses mean zero. */
export async function countLeadsByStatus(): Promise<
  Record<string, number>
> {
  const user = await requireUser();
  const rows = await withRLS(user.id, (tx) =>
    tx
      .select({
        status: contacts.leadStatus,
        count: sql<number>`count(*)::int`,
      })
      .from(contacts)
      .where(
        and(isNull(contacts.deletedAt), isNotNull(contacts.leadStatus)),
      )
      .groupBy(contacts.leadStatus),
  );

  const out: Record<string, number> = {};
  for (const row of rows) {
    if (row.status) out[row.status] = row.count;
  }
  return out;
}

/** Distinct non-empty sources, for the source filter. */
export async function listLeadSources() {
  const user = await requireUser();
  const rows = await withRLS(user.id, (tx) =>
    tx
      .selectDistinct({ source: contacts.leadSource })
      .from(contacts)
      .where(
        and(
          isNull(contacts.deletedAt),
          isNotNull(contacts.leadStatus),
          isNotNull(contacts.leadSource),
        ),
      )
      .orderBy(asc(contacts.leadSource)),
  );
  return rows.map((r) => r.source).filter((s): s is string => Boolean(s));
}

/** Forms that have produced at least one lead, for the form filter. */
export async function listFormsWithLeads() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .selectDistinct({ id: leadForms.id, name: leadForms.name })
      .from(contacts)
      .innerJoin(leadForms, eq(leadForms.id, contacts.leadFormId))
      .where(
        and(isNull(contacts.deletedAt), isNotNull(contacts.leadStatus)),
      )
      .orderBy(asc(leadForms.name)),
  );
}

/** Leads nobody has touched yet — the dashboard's follow-up nudge. */
export async function countNewLeads(): Promise<number> {
  const user = await requireUser();
  const rows = await withRLS(user.id, (tx) =>
    tx
      .select({ count: sql<number>`count(*)::int` })
      .from(contacts)
      .where(
        and(isNull(contacts.deletedAt), eq(contacts.leadStatus, "new")),
      ),
  );
  return rows[0]?.count ?? 0;
}
