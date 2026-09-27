import "server-only";
import {
  aliasedTable,
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lte,
  sql,
} from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import {
  activities,
  companies,
  contacts,
  deals,
  tasks,
} from "@/lib/db/schema";

export async function listRecentActivity(limit = 20) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(activities)
      .orderBy(desc(activities.createdAt))
      .limit(limit),
  );
}

export type ActivityListItem = Awaited<
  ReturnType<typeof listRecentActivity>
>[number];

export type DashboardStats = {
  openDealCount: number;
  pipelineValueCents: bigint;
  wonThisMonthCents: bigint;
  tasksDueCount: number;
  newLeadCount: number;
};

const DAY_MS = 86_400_000;

/**
 * Compact dashboard headline numbers. Replaces fetching every deal + every
 * task on the workspace just to compute four aggregates: instead the DB
 * does the math via two grouped SELECTs in parallel. Bandwidth: ~6 rows
 * vs O(n + m).
 */
export async function getDashboardStats(): Promise<DashboardStats> {
  const user = await requireUser();
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const endOfWeekIso = new Date(now.getTime() + 7 * DAY_MS)
    .toISOString()
    .slice(0, 10);

  return withRLS(user.id, async (tx) => {
    const [pipelineRow, wonRow, taskRow, leadRow] = await Promise.all([
      tx
        .select({
          count: sql<number>`count(*)::int`,
          valueCents: sql<bigint>`coalesce(sum(${deals.valueCents}), 0)::bigint`,
        })
        .from(deals)
        .where(
          and(
            isNull(deals.deletedAt),
            inArray(deals.stage, ["new", "qualified", "proposal"]),
          ),
        ),
      tx
        .select({
          valueCents: sql<bigint>`coalesce(sum(${deals.valueCents}), 0)::bigint`,
        })
        .from(deals)
        .where(
          and(
            isNull(deals.deletedAt),
            eq(deals.stage, "won"),
            gte(deals.updatedAt, startOfMonth),
          ),
        ),
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(tasks)
        .where(
          and(
            eq(tasks.completed, false),
            lte(tasks.dueDate, endOfWeekIso),
          ),
        ),
      // Leads nobody has followed up on yet.
      tx
        .select({ count: sql<number>`count(*)::int` })
        .from(contacts)
        .where(
          and(isNull(contacts.deletedAt), eq(contacts.leadStatus, "new")),
        ),
    ]);

    return {
      openDealCount: pipelineRow[0]?.count ?? 0,
      pipelineValueCents: BigInt(pipelineRow[0]?.valueCents ?? 0),
      wonThisMonthCents: BigInt(wonRow[0]?.valueCents ?? 0),
      tasksDueCount: taskRow[0]?.count ?? 0,
      newLeadCount: leadRow[0]?.count ?? 0,
    };
  });
}

/**
 * Top tasks for the dashboard's "upcoming" widget. Bounded SQL — no need
 * to pull every task on the workspace just to slice 8 off the front.
 * Shape mirrors `listTasks` so the existing UpcomingTasks component works
 * without changes.
 */
export async function listUpcomingTasks(limit = 8) {
  const user = await requireUser();
  const c = aliasedTable(contacts, "c");
  const endOfWeekIso = new Date(Date.now() + 7 * DAY_MS)
    .toISOString()
    .slice(0, 10);

  return withRLS(user.id, (tx) =>
    tx
      .select({
        task: tasks,
        contactFirstName: c.firstName,
        contactLastName: c.lastName,
        companyName: companies.name,
        dealTitle: deals.title,
      })
      .from(tasks)
      .leftJoin(c, eq(c.id, tasks.contactId))
      .leftJoin(companies, eq(companies.id, tasks.companyId))
      .leftJoin(deals, eq(deals.id, tasks.dealId))
      .where(
        and(
          eq(tasks.completed, false),
          lte(tasks.dueDate, endOfWeekIso),
        ),
      )
      .orderBy(asc(tasks.dueDate))
      .limit(limit),
  );
}
