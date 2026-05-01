import "server-only";
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { withRLS } from "@/lib/db";
import { companies, tagAssignments } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";

export async function listCompanies(opts: { tagIds?: string[] } = {}) {
  const user = await requireUser();

  return withRLS(user.id, (tx) => {
    const filters = [isNull(companies.deletedAt)];
    if (opts.tagIds && opts.tagIds.length > 0) {
      // Match any of the requested tags (OR semantics).
      filters.push(
        inArray(
          companies.id,
          tx
            .select({ id: tagAssignments.entityId })
            .from(tagAssignments)
            .where(
              and(
                eq(tagAssignments.entity, "company"),
                inArray(tagAssignments.tagId, opts.tagIds),
              ),
            ),
        ),
      );
    }

    return tx
      .select()
      .from(companies)
      .where(and(...filters))
      .orderBy(asc(companies.name));
  });
}

export async function listCompaniesForSelect() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select({ id: companies.id, name: companies.name })
      .from(companies)
      .where(isNull(companies.deletedAt))
      .orderBy(asc(companies.name)),
  );
}

// Lighter projection that still carries the fields BTW logic needs.
export async function listCompaniesForBilling() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select({
        id: companies.id,
        country: companies.country,
        vatNumber: companies.vatNumber,
      })
      .from(companies)
      .where(isNull(companies.deletedAt)),
  );
}

export async function getCompany(id: string) {
  const user = await requireUser();
  const rows = await withRLS(user.id, (tx) =>
    tx
      .select()
      .from(companies)
      .where(and(eq(companies.id, id), isNull(companies.deletedAt)))
      .limit(1),
  );
  return rows[0] ?? null;
}
