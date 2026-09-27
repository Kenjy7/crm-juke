import type { NextRequest } from "next/server";
import { recordOpen } from "@/features/marketing/tracking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 1×1 transparent GIF — the open pixel in campaign mail.
const PIXEL = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
  "base64",
);

function pixelResponse() {
  return new Response(new Uint8Array(PIXEL), {
    headers: {
      "Content-Type": "image/gif",
      "Content-Length": String(PIXEL.byteLength),
      // Mail clients cache aggressively; without this we'd only ever see
      // the first open.
      "Cache-Control": "no-store, no-cache, must-revalidate, private",
      Pragma: "no-cache",
    },
  });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  // Never let a tracking failure show up as a broken image in someone's
  // inbox — the pixel always comes back.
  try {
    await recordOpen(id);
  } catch {
    // ignored on purpose
  }
  return pixelResponse();
}
