import { NextResponse } from "next/server";
import { env } from "@/env";
import { runOverdueReminders } from "@/features/invoices/reminders";

// Vercel Cron sends GET requests; we also accept POST for manual testing.
// Auth: header `Authorization: Bearer ${CRON_SECRET}`. Vercel Cron sends
// this header automatically when the deployment has a CRON_SECRET set.

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(req: Request) {
  if (env.CRON_SECRET) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${env.CRON_SECRET}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const result = await runOverdueReminders();
  return NextResponse.json(result);
}

export const GET = handle;
export const POST = handle;
