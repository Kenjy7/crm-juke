import "server-only";
import { eq } from "drizzle-orm";
import { logActivity } from "@/lib/activity";
import type { Db, Tx } from "@/lib/db";
import { companies, contacts, prospects, type Prospect } from "@/lib/db/schema";
import { PROSPECT_ROW_SOURCE_LABELS } from "./schemas";

/**
 * Turns a prospect into a company plus a lead on that company. The business
 * name stands in as the lead's name until you know who to talk to.
 * Returns null when an insert came back empty.
 */
export async function createLeadFromProspect(
  db: Db | Tx,
  p: Prospect,
  actorId: string,
): Promise<{ companyId: string; contactId: string } | null> {
  const address = {
    addressLine1: p.addressLine1,
    postalCode: p.postalCode,
    city: p.city,
    country: p.country,
  };
  const [company] = await db
    .insert(companies)
    .values({
      workspaceId: p.workspaceId,
      name: p.name,
      website: p.website,
      industry: p.category,
      vatNumber: p.vatNumber,
      notes: p.notes,
      email: p.email,
      phone: p.phone,
      foundedYear: p.foundedOn ? Number(p.foundedOn.slice(0, 4)) : null,
      ...address,
    })
    .returning({ id: companies.id });
  if (!company) return null;

  const [lead] = await db
    .insert(contacts)
    .values({
      workspaceId: p.workspaceId,
      firstName: p.name,
      email: p.email,
      phone: p.phone,
      companyId: company.id,
      leadStatus: "new",
      leadSource: PROSPECT_ROW_SOURCE_LABELS[p.source],
      leadStatusChangedAt: new Date(),
      ...address,
    })
    .returning({ id: contacts.id });
  if (!lead) return null;

  await db
    .update(prospects)
    .set({
      status: "added",
      companyId: company.id,
      contactId: lead.id,
      reviewedAt: new Date(),
    })
    .where(eq(prospects.id, p.id));

  await logActivity(db, {
    workspaceId: p.workspaceId,
    actorId,
    verb: "created",
    objectType: "contact",
    objectId: lead.id,
    metadata: { name: p.name, lead: true, source: p.source },
  });

  return { companyId: company.id, contactId: lead.id };
}
