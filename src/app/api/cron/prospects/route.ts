import { NextResponse } from "next/server";
import { env } from "@/env";
import { secretsEqual } from "@/lib/crypto";
import { runDueProspectSearches } from "@/features/prospects/run";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(req: Request) {
  if (!env.CRON_SECRET) {
    return NextResponse.json(
      { error: "CRON_SECRET is not set" },
      { status: 503 },
    );
  }
  if (!secretsEqual(req.headers.get("authorization"), `Bearer ${env.CRON_SECRET}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const report = await runDueProspectSearches();
  return NextResponse.json(report);
}

export const GET = handle;
export const POST = handle;
