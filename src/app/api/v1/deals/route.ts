import { and, desc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authenticateApiKey } from "@/features/api-keys/auth";
import { db } from "@/lib/db";
import { deals } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function serialiseDeal<T extends { valueCents: bigint }>(d: T) {
  return { ...d, valueCents: d.valueCents.toString() };
}

export async function GET(req: Request) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? "50"), 200);

  const rows = await db
    .select()
    .from(deals)
    .where(
      and(eq(deals.workspaceId, ctx.workspaceId), isNull(deals.deletedAt)),
    )
    .orderBy(desc(deals.updatedAt))
    .limit(limit);

  return NextResponse.json({ data: rows.map(serialiseDeal) });
}
