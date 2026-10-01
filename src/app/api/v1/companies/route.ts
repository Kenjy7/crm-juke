import { and, asc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authenticateApiKey } from "@/features/api-keys/auth";
import { db } from "@/lib/db";
import { companies } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const requested = Number.parseInt(url.searchParams.get("limit") ?? "50", 10);
  const limit = Number.isFinite(requested)
    ? Math.min(Math.max(requested, 1), 200)
    : 50;

  const rows = await db
    .select()
    .from(companies)
    .where(
      and(
        eq(companies.workspaceId, ctx.workspaceId),
        isNull(companies.deletedAt),
      ),
    )
    .orderBy(asc(companies.name))
    .limit(limit);

  return NextResponse.json({ data: rows });
}
