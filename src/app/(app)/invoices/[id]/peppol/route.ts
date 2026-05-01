import { NextResponse } from "next/server";
import { getInvoice } from "@/features/invoices/queries";
import { buildInvoiceUbl } from "@/features/peppol/ubl";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const invoice = await getInvoice(id);
  if (!invoice) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const built = buildInvoiceUbl(invoice);
  if (!built.ok) {
    return NextResponse.json(
      { error: "UBL validation failed", details: built.errors },
      { status: 422 },
    );
  }

  return new NextResponse(built.xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Content-Disposition": `attachment; filename="${invoice.number}.peppol.xml"`,
    },
  });
}
