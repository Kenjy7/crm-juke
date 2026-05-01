import "server-only";
import { and, count, desc, eq, isNull, sum } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { deals, timeEntries } from "@/lib/db/schema";

export async function listTimeEntries(opts: { limit?: number } = {}) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select({
        entry: timeEntries,
        dealTitle: deals.title,
      })
      .from(timeEntries)
      .leftJoin(deals, eq(deals.id, timeEntries.dealId))
      .orderBy(desc(timeEntries.date), desc(timeEntries.createdAt))
      .limit(opts.limit ?? 200),
  );
}

export type TimeEntryListItem = Awaited<
  ReturnType<typeof listTimeEntries>
>[number];

export async function listUnbilledForDeal(dealId: string) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(timeEntries)
      .where(
        and(eq(timeEntries.dealId, dealId), isNull(timeEntries.invoicedAt)),
      )
      .orderBy(timeEntries.date),
  );
}

export async function getDealTimeSummary(dealId: string) {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [allRow] = await tx
      .select({
        totalMinutes: sum(timeEntries.minutes).mapWith(Number),
        count: count(),
      })
      .from(timeEntries)
      .where(eq(timeEntries.dealId, dealId));

    const [unbilledRow] = await tx
      .select({
        totalMinutes: sum(timeEntries.minutes).mapWith(Number),
        count: count(),
      })
      .from(timeEntries)
      .where(
        and(eq(timeEntries.dealId, dealId), isNull(timeEntries.invoicedAt)),
      );

    return {
      totalMinutes: allRow?.totalMinutes ?? 0,
      totalCount: allRow?.count ?? 0,
      unbilledMinutes: unbilledRow?.totalMinutes ?? 0,
      unbilledCount: unbilledRow?.count ?? 0,
    };
  });
}
