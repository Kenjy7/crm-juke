import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { prospects, prospectSearches } from "@/lib/db/schema";
import type { ProspectStatus } from "./schemas";

export async function listProspectSearches() {
  const { userId, workspaceId } = await requireWorkspace();
  return withRLS(userId, (tx) =>
    tx
      .select()
      .from(prospectSearches)
      .where(eq(prospectSearches.workspaceId, workspaceId))
      .orderBy(prospectSearches.createdAt),
  );
}

export async function listProspects(opts: {
  status: ProspectStatus;
  searchId?: string;
}) {
  const { userId, workspaceId } = await requireWorkspace();
  return withRLS(userId, (tx) => {
    const filters = [
      eq(prospects.workspaceId, workspaceId),
      eq(prospects.status, opts.status),
    ];
    if (opts.searchId) filters.push(eq(prospects.searchId, opts.searchId));
    return tx
      .select({
        prospect: prospects,
        searchName: prospectSearches.name,
      })
      .from(prospects)
      .leftJoin(prospectSearches, eq(prospectSearches.id, prospects.searchId))
      .where(and(...filters))
      .orderBy(desc(prospects.createdAt))
      .limit(500);
  });
}

export type ProspectListItem = Awaited<ReturnType<typeof listProspects>>[number];

export async function countProspectsByStatus(): Promise<Record<string, number>> {
  const { userId, workspaceId } = await requireWorkspace();
  const rows = await withRLS(userId, (tx) =>
    tx
      .select({ status: prospects.status, count: sql<number>`count(*)::int` })
      .from(prospects)
      .where(eq(prospects.workspaceId, workspaceId))
      .groupBy(prospects.status),
  );
  return Object.fromEntries(rows.map((r) => [r.status, r.count]));
}
