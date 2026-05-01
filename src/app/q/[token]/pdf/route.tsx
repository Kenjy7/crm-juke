import { renderToStream } from "@react-pdf/renderer";
import { notFound } from "next/navigation";
import { QuoteDocument } from "@/features/quotes/pdf/quote-document";
import { getQuoteByPublicToken } from "@/features/quotes/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ token: string }> },
) {
  const { token } = await ctx.params;
  const quote = await getQuoteByPublicToken(token);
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
