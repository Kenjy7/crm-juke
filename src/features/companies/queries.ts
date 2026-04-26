import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { withRLS } from "@/lib/db";
import { companies } from "@/lib/db/schema";
import { requireUser } from "@/lib/auth";

export async function listCompanies() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(companies)
      .where(isNull(companies.deletedAt))
      .orderBy(asc(companies.name)),
  );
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
