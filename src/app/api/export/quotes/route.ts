import { eq, isNull } from "drizzle-orm";
import { csvFromRows, csvResponse } from "@/lib/csv";
import { withRLS } from "@/lib/db";
import { companies, quotes } from "@/lib/db/schema";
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

  const rows = await withRLS(user.id, (tx) =>
    tx
      .select({
        quote: quotes,
        companyName: companies.name,
      })
      .from(quotes)
      .leftJoin(companies, eq(companies.id, quotes.companyId))
      .where(isNull(quotes.deletedAt)),
  );

  const csv = csvFromRows(
    rows.map(({ quote: q, companyName }) => ({
      id: q.id,
      number: q.number,
      title: q.title,
      status: q.status,
      currency: q.currency,
      issue_date: q.issueDate,
      valid_until: q.validUntil,
      customer: companyName,
      subtotal: centsToInput(q.subtotalCents),
      vat: centsToInput(q.vatCents),
      total: centsToInput(q.totalCents),
      sent_at: q.sentAt,
      accepted_at: q.acceptedAt,
      rejected_at: q.rejectedAt,
      created_at: q.createdAt,
    })),
    [
      { key: "id", header: "id" },
      { key: "number", header: "number" },
      { key: "title", header: "title" },
      { key: "status", header: "status" },
      { key: "currency", header: "currency" },
      { key: "issue_date", header: "issue_date" },
      { key: "valid_until", header: "valid_until" },
      { key: "customer", header: "customer" },
      { key: "subtotal", header: "subtotal" },
      { key: "vat", header: "vat" },
      { key: "total", header: "total" },
      { key: "sent_at", header: "sent_at" },
      { key: "accepted_at", header: "accepted_at" },
      { key: "rejected_at", header: "rejected_at" },
      { key: "created_at", header: "created_at" },
    ],
  );

  return csvResponse(csv, "quotes");
}
