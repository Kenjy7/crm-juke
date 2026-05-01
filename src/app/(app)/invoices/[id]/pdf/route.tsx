import { renderToStream } from "@react-pdf/renderer";
import { notFound } from "next/navigation";
import { InvoiceDocument } from "@/features/invoices/pdf/invoice-document";
import { getInvoice } from "@/features/invoices/queries";

// Force Node runtime — @react-pdf/renderer needs Node-only APIs.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const invoice = await getInvoice(id);
  if (!invoice) notFound();

  const stream = await renderToStream(<InvoiceDocument invoice={invoice} />);

  return new Response(stream as unknown as ReadableStream, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${invoice.number}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
