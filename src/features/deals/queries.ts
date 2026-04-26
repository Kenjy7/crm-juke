import "server-only";
import { aliasedTable, and, asc, desc, eq, isNull } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { companies, contacts, deals } from "@/lib/db/schema";
import type { DealStage } from "@/features/deals/schemas";

export async function listDeals(opts: { stage?: DealStage } = {}) {
  const user = await requireUser();
  const c = aliasedTable(contacts, "c");

  return withRLS(user.id, (tx) =>
    tx
      .select({
        deal: deals,
        companyName: companies.name,
        contactFirstName: c.firstName,
        contactLastName: c.lastName,
      })
      .from(deals)
      .leftJoin(companies, eq(companies.id, deals.companyId))
      .leftJoin(c, eq(c.id, deals.contactId))
      .where(
        and(
          isNull(deals.deletedAt),
          opts.stage ? eq(deals.stage, opts.stage) : undefined,
        ),
      )
      .orderBy(desc(deals.updatedAt)),
  );
}

export type DealListItem = Awaited<ReturnType<typeof listDeals>>[number];

export async function listDealsForSelect() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select({ id: deals.id, title: deals.title })
      .from(deals)
      .where(isNull(deals.deletedAt))
      .orderBy(asc(deals.title)),
  );
}

export type DealSelectOption = Awaited<
  ReturnType<typeof listDealsForSelect>
>[number];

export async function listDealsByStage() {
  const user = await requireUser();
  const c = aliasedTable(contacts, "c");

  return withRLS(user.id, (tx) =>
    tx
      .select({
        deal: deals,
        companyName: companies.name,
        contactFirstName: c.firstName,
        contactLastName: c.lastName,
      })
      .from(deals)
      .leftJoin(companies, eq(companies.id, deals.companyId))
      .leftJoin(c, eq(c.id, deals.contactId))
      .where(isNull(deals.deletedAt))
      .orderBy(asc(deals.updatedAt)),
  );
}

export async function getDeal(id: string) {
  const user = await requireUser();
  const c = aliasedTable(contacts, "c");

  const rows = await withRLS(user.id, (tx) =>
    tx
      .select({
        deal: deals,
        company: { id: companies.id, name: companies.name },
        contact: {
          id: c.id,
          firstName: c.firstName,
          lastName: c.lastName,
        },
      })
      .from(deals)
      .leftJoin(companies, eq(companies.id, deals.companyId))
      .leftJoin(c, eq(c.id, deals.contactId))
      .where(and(eq(deals.id, id), isNull(deals.deletedAt)))
      .limit(1),
  );
  return rows[0] ?? null;
}
