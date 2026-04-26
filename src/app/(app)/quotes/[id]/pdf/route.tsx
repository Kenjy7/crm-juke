import { renderToStream } from "@react-pdf/renderer";
import { notFound } from "next/navigation";
import { QuoteDocument } from "@/features/quotes/pdf/quote-document";
import { getQuote } from "@/features/quotes/queries";

// Force Node runtime — @react-pdf/renderer needs Node-only APIs.
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  const { id } = await ctx.params;
  const quote = await getQuote(id);
  if (!quote) notFound();

  const stream = await renderToStream(<QuoteDocument quote={quote} />);

  return new Response(stream as unknown as ReadableStream, {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${quote.number}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
