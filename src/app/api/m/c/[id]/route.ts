import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/env";
import { recordClick } from "@/features/marketing/tracking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Click tracking: records the click, then forwards to the real link. Only
// signed targets (or, for older mail, links present in the campaign body)
// are followed, so this can't be turned into a generic open redirect.
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const target = req.nextUrl.searchParams.get("u");
  const sig = req.nextUrl.searchParams.get("s");

  let destination: string | null = null;
  try {
    destination = await recordClick(id, target, sig);
  } catch {
    destination = null;
  }

  if (!destination) {
    // Unverified target: never forward to it.
    return NextResponse.redirect(env.NEXT_PUBLIC_APP_URL);
  }

  return NextResponse.redirect(destination);
}
