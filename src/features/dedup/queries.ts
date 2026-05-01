import "server-only";
import { and, eq, isNull, sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { companies, contacts } from "@/lib/db/schema";

// Two contacts are considered a duplicate when they share a normalised
// email (lowercase, trimmed). We surface clusters of size >= 2 so the
// user can pick a primary and merge.
export async function findDuplicateContactClusters() {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const rows = await tx
      .select({
        id: contacts.id,
        firstName: contacts.firstName,
        lastName: contacts.lastName,
        email: contacts.email,
        phone: contacts.phone,
        companyId: contacts.companyId,
        createdAt: contacts.createdAt,
      })
      .from(contacts)
      .where(
        and(
          isNull(contacts.deletedAt),
          sql`${contacts.email} IS NOT NULL AND ${contacts.email} <> ''`,
        ),
      );

    const clusters = new Map<string, typeof rows>();
    for (const r of rows) {
      const key = (r.email ?? "").trim().toLowerCase();
      if (!key) continue;
      const existing = clusters.get(key);
      if (existing) existing.push(r);
      else clusters.set(key, [r]);
    }
    return Array.from(clusters.entries())
      .filter(([, c]) => c.length >= 2)
      .map(([email, group]) => ({ email, contacts: group }));
  });
}

function normaliseCompanyKey(name: string, vat: string | null): string {
  if (vat && vat.trim().length > 0) {
    return `vat:${vat.trim().toUpperCase().replace(/\s+/g, "")}`;
  }
  return `name:${name.trim().toLowerCase().replace(/\s+/g, " ")}`;
}

// Companies group on VAT first (high signal), fall back to normalised name.
export async function findDuplicateCompanyClusters() {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const rows = await tx
      .select({
        id: companies.id,
        name: companies.name,
        vatNumber: companies.vatNumber,
        country: companies.country,
        website: companies.website,
        createdAt: companies.createdAt,
      })
      .from(companies)
      .where(isNull(companies.deletedAt));

    const clusters = new Map<string, typeof rows>();
    for (const r of rows) {
      const key = normaliseCompanyKey(r.name, r.vatNumber);
      const existing = clusters.get(key);
      if (existing) existing.push(r);
      else clusters.set(key, [r]);
    }
    return Array.from(clusters.entries())
      .filter(([, c]) => c.length >= 2)
      .map(([key, group]) => ({ key, companies: group }));
  });
}

export async function getCompaniesForMerge(ids: string[]) {
  if (ids.length === 0) return [];
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(companies)
      .where(
        and(
          isNull(companies.deletedAt),
          sql`${companies.id} IN (${sql.join(
            ids.map((id) => sql`${id}::uuid`),
            sql`, `,
          )})`,
        ),
      ),
  );
}

export async function getContactsForMerge(ids: string[]) {
  if (ids.length === 0) return [];
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(contacts)
      .where(
        and(
          isNull(contacts.deletedAt),
          sql`${contacts.id} IN (${sql.join(
            ids.map((id) => sql`${id}::uuid`),
            sql`, `,
          )})`,
        ),
      ),
  );
}
