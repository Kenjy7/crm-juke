import "server-only";
import { and, asc, eq, isNull } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { companies, contacts } from "@/lib/db/schema";

export async function listContacts(
  opts: { companyId?: string } = {},
) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select({
        contact: contacts,
        companyName: companies.name,
      })
      .from(contacts)
      .leftJoin(companies, eq(companies.id, contacts.companyId))
      .where(
        and(
          isNull(contacts.deletedAt),
          opts.companyId ? eq(contacts.companyId, opts.companyId) : undefined,
        ),
      )
      .orderBy(asc(contacts.firstName), asc(contacts.lastName)),
  );
}

export type ContactListItem = Awaited<ReturnType<typeof listContacts>>[number];

export async function listContactsForSelect() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select({
        id: contacts.id,
        firstName: contacts.firstName,
        lastName: contacts.lastName,
        companyId: contacts.companyId,
      })
      .from(contacts)
      .where(isNull(contacts.deletedAt))
      .orderBy(asc(contacts.firstName), asc(contacts.lastName)),
  );
}

export type ContactSelectOption = Awaited<
  ReturnType<typeof listContactsForSelect>
>[number];

export async function getContact(id: string) {
  const user = await requireUser();
  const rows = await withRLS(user.id, (tx) =>
    tx
      .select({
        contact: contacts,
        company: { id: companies.id, name: companies.name },
      })
      .from(contacts)
      .leftJoin(companies, eq(companies.id, contacts.companyId))
      .where(and(eq(contacts.id, id), isNull(contacts.deletedAt)))
      .limit(1),
  );
  return rows[0] ?? null;
}
