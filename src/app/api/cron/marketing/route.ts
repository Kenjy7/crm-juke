import { NextResponse } from "next/server";
import { env } from "@/env";
import { secretsEqual } from "@/lib/crypto";
import { runCampaignSends } from "@/features/campaigns/sender";
import { runSequences } from "@/features/sequences/runner";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Every 5 minutes: push the next slice of any sending campaign, then move
// nurture sequences forward. Both are bounded per run, so a big audience
// simply takes a few ticks.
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

  const campaigns = await runCampaignSends();
  const sequences = await runSequences();

  return NextResponse.json({ campaigns, sequences });
}

export const GET = handle;
export const POST = handle;
