import { and, eq, isNull } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authenticateApiKey } from "@/features/api-keys/auth";
import { db } from "@/lib/db";
import { deals } from "@/lib/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  const ctx = await authenticateApiKey(req);
  if (!ctx) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Invalid id" }, { status: 400 });
  }

  const [row] = await db
    .select()
    .from(deals)
    .where(
      and(
        eq(deals.id, id),
        eq(deals.workspaceId, ctx.workspaceId),
        isNull(deals.deletedAt),
      ),
    )
    .limit(1);

  if (!row) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({
    data: { ...row, valueCents: row.valueCents.toString() },
  });
}
