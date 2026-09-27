import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { requireUser, requireWorkspace } from "@/lib/auth";
import { withRLS, type Db } from "@/lib/db";
import { companies, contacts, segments } from "@/lib/db/schema";
import { buildSegmentCondition, mailableContactCondition } from "./rules";
import type { SegmentRule } from "./schemas";

type Tx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

export async function listSegments() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx.select().from(segments).orderBy(asc(segments.name)),
  );
}

export type SegmentListItem = Awaited<ReturnType<typeof listSegments>>[number];

export async function getSegment(id: string) {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [row] = await tx
      .select()
      .from(segments)
      .where(eq(segments.id, id))
      .limit(1);
    return row ?? null;
  });
}

/**
 * The contacts a segment resolves to right now. Shared by the preview in
 * the UI, the campaign audience snapshot and sequence auto-enrolment, so
 * "who is in this segment" only ever has one answer.
 */
export async function selectSegmentMembers(
  tx: Tx,
  workspaceId: string,
  match: "all" | "any",
  rules: SegmentRule[],
  limit?: number,
) {
  const where = and(
    mailableContactCondition(workspaceId),
    buildSegmentCondition(match, rules),
  );

  const query = tx
    .select({
      id: contacts.id,
      firstName: contacts.firstName,
      lastName: contacts.lastName,
      email: contacts.email,
      companyName: companies.name,
    })
    .from(contacts)
    .leftJoin(companies, eq(companies.id, contacts.companyId))
    .where(where)
    .orderBy(asc(contacts.firstName), asc(contacts.lastName));

  return limit ? query.limit(limit) : query;
}

export async function countSegmentMembers(
  tx: Tx,
  workspaceId: string,
  match: "all" | "any",
  rules: SegmentRule[],
): Promise<number> {
  const [row] = await tx
    .select({ count: sql<number>`count(*)::int` })
    .from(contacts)
    .where(
      and(
        mailableContactCondition(workspaceId),
        buildSegmentCondition(match, rules),
      ),
    );
  return row?.count ?? 0;
}

/** Member counts for a list of segments, for the overview table. */
export async function getSegmentCounts(
  rows: { id: string; match: "all" | "any"; rules: SegmentRule[] }[],
): Promise<Map<string, number>> {
  const { userId, workspaceId } = await requireWorkspace();
  const counts = new Map<string, number>();
  if (rows.length === 0) return counts;

  await withRLS(userId, async (tx) => {
    for (const row of rows) {
      counts.set(
        row.id,
        await countSegmentMembers(tx, workspaceId, row.match, row.rules),
      );
    }
  });
  return counts;
}
