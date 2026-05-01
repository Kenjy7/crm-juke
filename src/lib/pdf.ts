import "server-only";
import { renderToStream } from "@react-pdf/renderer";

type DocumentElement = Parameters<typeof renderToStream>[0];

export async function renderPdfToBuffer(
  document: DocumentElement,
): Promise<Buffer> {
  const stream = await renderToStream(document);
  const chunks: Buffer[] = [];
  for await (const chunk of stream as unknown as AsyncIterable<
    Buffer | string
  >) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}
