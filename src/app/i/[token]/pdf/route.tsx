import { renderToStream } from "@react-pdf/renderer";
import { notFound } from "next/navigation";
import { InvoiceDocument } from "@/features/invoices/pdf/invoice-document";
import { getInvoiceByPublicToken } from "@/features/invoices/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token } = await ctx.params;
  const invoice = await getInvoiceByPublicToken(token);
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
