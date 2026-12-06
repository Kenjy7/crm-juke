import { NextResponse } from "next/server";
import { env } from "@/env";
import { secretsEqual } from "@/lib/crypto";
import { isDemoMode } from "@/lib/demo";
import { resetDemoWorkspace } from "@/features/demo/reset";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Rebuilds the shared demo workspace. Does nothing outside demo mode, so a
// self-hosted instance can never wipe real data through this route.
async function handle(req: Request) {
  if (!isDemoMode()) {
    return NextResponse.json({ skipped: "not in demo mode" });
  }
  if (!env.CRON_SECRET) {
    return NextResponse.json(
      { error: "CRON_SECRET is not set" },
      { status: 503 },
    );
  }
  if (
    !secretsEqual(req.headers.get("authorization"), `Bearer ${env.CRON_SECRET}`)
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const report = await resetDemoWorkspace();
  return NextResponse.json(report);
}

export const GET = handle;
export const POST = handle;
