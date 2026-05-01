import { and, asc, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authenticateApiKey } from "@/features/api-keys/auth";
import { db } from "@/lib/db";
import { contacts } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const limit = Math.min(Number(url.searchParams.get("limit") ?? "50"), 200);

  const rows = await db
    .select()
    .from(contacts)
    .where(
      and(
        eq(contacts.workspaceId, ctx.workspaceId),
        isNull(contacts.deletedAt),
      ),
    )
    .orderBy(asc(contacts.firstName))
    .limit(limit);

  return NextResponse.json({ data: rows });
}
