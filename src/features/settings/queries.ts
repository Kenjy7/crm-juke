import "server-only";
import { desc, eq, isNotNull } from "drizzle-orm";
import { requireUser, requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { companies, contacts, deals, workspaces } from "@/lib/db/schema";

export async function getWorkspace() {
  const user = await requireUser();
  const { workspaceId } = await requireWorkspace();

  return withRLS(user.id, async (tx) => {
    const [row] = await tx
      .select()
      .from(workspaces)
      .where(eq(workspaces.id, workspaceId))
      .limit(1);
    return row ?? null;
  });
}

export async function listTrash() {
  const user = await requireUser();

  return withRLS(user.id, async (tx) => {
    const [companyRows, contactRows, dealRows] = await Promise.all([
      tx
        .select()
        .from(companies)
        .where(isNotNull(companies.deletedAt))
        .orderBy(desc(companies.deletedAt)),
      tx
        .select()
        .from(contacts)
        .where(isNotNull(contacts.deletedAt))
        .orderBy(desc(contacts.deletedAt)),
      tx
        .select()
        .from(deals)
        .where(isNotNull(deals.deletedAt))
        .orderBy(desc(deals.deletedAt)),
    ]);

    return {
      companies: companyRows,
      contacts: contactRows,
      deals: dealRows,
    };
  });
}
