import { NextResponse } from "next/server";
import { env } from "@/env";
import { secretsEqual } from "@/lib/crypto";
import { syncAllMailAccounts } from "@/features/mail-accounts/sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Safety-net sync for every connected mailbox. While someone has the app
// open, the browser also triggers a sync every few minutes.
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
  const results = await syncAllMailAccounts();
  return NextResponse.json({ results });
}

export const GET = handle;
export const POST = handle;
