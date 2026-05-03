import { NextResponse } from "next/server";
import { env } from "@/env";
import { purgeOldTrash } from "@/features/trash/purge";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handle(req: Request) {
  if (env.CRON_SECRET) {
    const auth = req.headers.get("authorization");
    if (auth !== `Bearer ${env.CRON_SECRET}`) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const report = await purgeOldTrash();
  return NextResponse.json(report);
}

export const GET = handle;
export const POST = handle;
