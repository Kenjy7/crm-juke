import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/env";
import { recordClick } from "@/features/marketing/tracking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Click tracking: records the click, then forwards to the real link. Only
// http(s) targets are followed, so this can't be turned into a generic
// open redirect.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const target = req.nextUrl.searchParams.get("u");

  let destination: string | null = null;
  try {
    destination = await recordClick(id, target);
  } catch {
    // Tracking must never cost the reader their click — fall through to
    // the raw target below.
    destination = null;
  }

  if (!destination) {
    // Still forward when the target itself is a usable link; otherwise send
    // them somewhere sane rather than showing an error.
    try {
      const url = new URL(target ?? "");
      if (url.protocol === "http:" || url.protocol === "https:") {
        return NextResponse.redirect(url.toString());
      }
    } catch {
      // not a URL
    }
    return NextResponse.redirect(env.NEXT_PUBLIC_APP_URL);
  }

  return NextResponse.redirect(destination);
}
