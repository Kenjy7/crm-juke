import { isNull } from "drizzle-orm";
import { csvFromRows, csvResponse } from "@/lib/csv";
import { withRLS } from "@/lib/db";
import { companies } from "@/lib/db/schema";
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
    tx.select().from(companies).where(isNull(companies.deletedAt)),
  );

  const csv = csvFromRows(
    rows.map((r) => ({
      id: r.id,
      name: r.name,
      industry: r.industry,
      website: r.website,
      email: r.email,
      phone: r.phone,
      linkedin_url: r.linkedinUrl,
      vat_number: r.vatNumber,
      address_line1: r.addressLine1,
      address_line2: r.addressLine2,
      postal_code: r.postalCode,
      city: r.city,
      country: r.country,
      notes: r.notes,
      created_at: r.createdAt,
      updated_at: r.updatedAt,
    })),
    [
      { key: "id", header: "id" },
      { key: "name", header: "name" },
      { key: "industry", header: "industry" },
      { key: "website", header: "website" },
      { key: "email", header: "email" },
      { key: "phone", header: "phone" },
      { key: "linkedin_url", header: "linkedin_url" },
      { key: "vat_number", header: "vat_number" },
      { key: "address_line1", header: "address_line1" },
      { key: "address_line2", header: "address_line2" },
      { key: "postal_code", header: "postal_code" },
      { key: "city", header: "city" },
      { key: "country", header: "country" },
      { key: "notes", header: "notes" },
      { key: "created_at", header: "created_at" },
      { key: "updated_at", header: "updated_at" },
    ],
  );

  return csvResponse(csv, "companies");
}
