import { aliasedTable, eq, isNull } from "drizzle-orm";
import { csvFromRows, csvResponse } from "@/lib/csv";
import { withRLS } from "@/lib/db";
import { companies, contacts, deals } from "@/lib/db/schema";
import { requireWorkspace } from "@/lib/auth";
import { centsToInput } from "@/lib/format";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { user, role } = await requireWorkspace();
  // A full export is the whole customer base in one file: owners/admins only.
  if (role !== "owner" && role !== "admin") {
    return new Response("Only owners and admins can export data", {
      status: 403,
    });
  }
  const c = aliasedTable(contacts, "c");

  const rows = await withRLS(user.id, (tx) =>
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
      .where(isNull(deals.deletedAt)),
  );

  const csv = csvFromRows(
    rows.map(({ deal: d, companyName, contactFirstName, contactLastName }) => ({
      id: d.id,
      title: d.title,
      stage: d.stage,
      value: centsToInput(d.valueCents),
      currency: d.currency,
      company: companyName,
      contact: [contactFirstName, contactLastName].filter(Boolean).join(" "),
      expected_close_date: d.expectedCloseDate,
      created_at: d.createdAt,
      updated_at: d.updatedAt,
    })),
    [
      { key: "id", header: "id" },
      { key: "title", header: "title" },
      { key: "stage", header: "stage" },
      { key: "value", header: "value" },
      { key: "currency", header: "currency" },
      { key: "company", header: "company" },
      { key: "contact", header: "contact" },
      { key: "expected_close_date", header: "expected_close_date" },
      { key: "created_at", header: "created_at" },
      { key: "updated_at", header: "updated_at" },
    ],
  );

  return csvResponse(csv, "deals");
}
