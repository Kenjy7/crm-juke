import { eq, isNull } from "drizzle-orm";
import { csvFromRows, csvResponse } from "@/lib/csv";
import { withRLS } from "@/lib/db";
import { companies, contacts } from "@/lib/db/schema";
import { requireWorkspace } from "@/lib/auth";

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

  const rows = await withRLS(user.id, (tx) =>
    tx
      .select({
        contact: contacts,
        companyName: companies.name,
      })
      .from(contacts)
      .leftJoin(companies, eq(companies.id, contacts.companyId))
      .where(isNull(contacts.deletedAt)),
  );

  const csv = csvFromRows(
    rows.map(({ contact: c, companyName }) => ({
      id: c.id,
      first_name: c.firstName,
      last_name: c.lastName,
      email: c.email,
      phone: c.phone,
      role: c.role,
      linkedin_url: c.linkedinUrl,
      company: companyName,
      address_line1: c.addressLine1,
      address_line2: c.addressLine2,
      postal_code: c.postalCode,
      city: c.city,
      country: c.country,
      created_at: c.createdAt,
      updated_at: c.updatedAt,
    })),
    [
      { key: "id", header: "id" },
      { key: "first_name", header: "first_name" },
      { key: "last_name", header: "last_name" },
      { key: "email", header: "email" },
      { key: "phone", header: "phone" },
      { key: "role", header: "role" },
      { key: "linkedin_url", header: "linkedin_url" },
      { key: "company", header: "company" },
      { key: "address_line1", header: "address_line1" },
      { key: "address_line2", header: "address_line2" },
      { key: "postal_code", header: "postal_code" },
      { key: "city", header: "city" },
      { key: "country", header: "country" },
      { key: "created_at", header: "created_at" },
      { key: "updated_at", header: "updated_at" },
    ],
  );

  return csvResponse(csv, "contacts");
}
