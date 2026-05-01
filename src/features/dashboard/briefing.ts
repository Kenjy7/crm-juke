import "server-only";
import { and, eq, inArray, isNotNull, isNull, lt, sql, sum } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import {
  companies,
  deals,
  invoices,
  quotes,
  tasks,
  timeEntries,
} from "@/lib/db/schema";

const DAY_MS = 86_400_000;

function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export type BriefingItem = {
  kind:
    | "task_overdue"
    | "task_today"
    | "deal_stale"
    | "deal_close_overdue"
    | "quote_no_response"
    | "invoice_overdue"
    | "unbilled_hours";
  title: string;
  body: string | null;
  link: string | null;
  severity: "info" | "warn" | "alert";
};

export type Briefing = {
  items: BriefingItem[];
  unbilledMinutes: number;
  unbilledValueCents: bigint;
};

export async function getDailyBriefing(): Promise<Briefing> {
  const user = await requireUser();
  const today = todayIso();
  const fourteenDaysAgo = new Date(Date.now() - 14 * DAY_MS);
  const sevenDaysAgo = new Date(Date.now() - 7 * DAY_MS);

  return withRLS(user.id, async (tx) => {
    const [
      overdueTasks,
      todayTasks,
      staleDeals,
      closeOverdueDeals,
      staleQuotes,
      overdueInvoices,
      unbilledRow,
    ] = await Promise.all([
      // Tasks overdue (assigned to me, or unassigned, due before today)
      tx
        .select({ id: tasks.id, title: tasks.title, dueDate: tasks.dueDate })
        .from(tasks)
        .where(
          and(
            eq(tasks.completed, false),
            isNotNull(tasks.dueDate),
            lt(tasks.dueDate, today),
          ),
        )
        .orderBy(tasks.dueDate)
        .limit(5),

      // Tasks due today
      tx
        .select({ id: tasks.id, title: tasks.title })
        .from(tasks)
        .where(
          and(eq(tasks.completed, false), eq(tasks.dueDate, today)),
        )
        .limit(10),

      // Open deals with no activity in 14 days
      tx
        .select({
          id: deals.id,
          title: deals.title,
          companyName: companies.name,
          updatedAt: deals.updatedAt,
        })
        .from(deals)
        .leftJoin(companies, eq(companies.id, deals.companyId))
        .where(
          and(
            isNull(deals.deletedAt),
            inArray(deals.stage, ["new", "qualified", "proposal"]),
            lt(deals.updatedAt, fourteenDaysAgo),
          ),
        )
        .orderBy(deals.updatedAt)
        .limit(5),

      // Open deals past their expected close date
      tx
        .select({
          id: deals.id,
          title: deals.title,
          expectedCloseDate: deals.expectedCloseDate,
        })
        .from(deals)
        .where(
          and(
            isNull(deals.deletedAt),
            inArray(deals.stage, ["new", "qualified", "proposal"]),
            isNotNull(deals.expectedCloseDate),
            lt(deals.expectedCloseDate, today),
          ),
        )
        .limit(5),

      // Quotes sent > 7 days ago, no response
      tx
        .select({
          id: quotes.id,
          number: quotes.number,
          companyName: companies.name,
          sentAt: quotes.sentAt,
        })
        .from(quotes)
        .leftJoin(companies, eq(companies.id, quotes.companyId))
        .where(
          and(
            isNull(quotes.deletedAt),
            eq(quotes.status, "sent"),
            isNotNull(quotes.sentAt),
            lt(quotes.sentAt, sevenDaysAgo),
          ),
        )
        .limit(5),

      // Sent invoices past their due date
      tx
        .select({
          id: invoices.id,
          number: invoices.number,
          dueDate: invoices.dueDate,
          companyName: companies.name,
        })
        .from(invoices)
        .leftJoin(companies, eq(companies.id, invoices.companyId))
        .where(
          and(
            isNull(invoices.deletedAt),
            eq(invoices.status, "sent"),
            lt(invoices.dueDate, today),
          ),
        )
        .limit(5),

      // Unbilled time aggregate
      tx
        .select({
          totalMinutes: sum(timeEntries.minutes).mapWith(Number),
          totalValueCents: sql<string>`coalesce(sum(${timeEntries.minutes}::bigint * ${timeEntries.hourlyRateCents} / 60), 0)`,
        })
        .from(timeEntries)
        .where(isNull(timeEntries.invoicedAt)),
    ]);

    const items: BriefingItem[] = [];

    if (overdueTasks.length > 0) {
      items.push({
        kind: "task_overdue",
        title: `${overdueTasks.length} overdue ${overdueTasks.length === 1 ? "task" : "tasks"}`,
        body: overdueTasks.map((t) => t.title).slice(0, 3).join(" · "),
        link: "/tasks",
        severity: "alert",
      });
    }

    if (todayTasks.length > 0) {
      items.push({
        kind: "task_today",
        title: `${todayTasks.length} ${todayTasks.length === 1 ? "task" : "tasks"} due today`,
        body: todayTasks.map((t) => t.title).slice(0, 3).join(" · "),
        link: "/tasks",
        severity: "warn",
      });
    }

    for (const inv of overdueInvoices) {
      items.push({
        kind: "invoice_overdue",
        title: `Invoice ${inv.number} overdue`,
        body: inv.companyName ?? null,
        link: `/invoices/${inv.id}`,
        severity: "alert",
      });
    }

    for (const q of staleQuotes) {
      const days = q.sentAt
        ? Math.round((Date.now() - q.sentAt.getTime()) / DAY_MS)
        : null;
      items.push({
        kind: "quote_no_response",
        title: `Quote ${q.number}: no response in ${days ?? "—"} days`,
        body: q.companyName ?? null,
        link: `/quotes/${q.id}`,
        severity: "warn",
      });
    }

    for (const d of closeOverdueDeals) {
      items.push({
        kind: "deal_close_overdue",
        title: `${d.title}: expected close passed`,
        body: d.expectedCloseDate
          ? `was ${d.expectedCloseDate}`
          : null,
        link: `/deals/${d.id}`,
        severity: "warn",
      });
    }

    for (const d of staleDeals) {
      const days = Math.round((Date.now() - d.updatedAt.getTime()) / DAY_MS);
      items.push({
        kind: "deal_stale",
        title: `${d.title}: ${days} days without activity`,
        body: d.companyName ?? null,
        link: `/deals/${d.id}`,
        severity: "info",
      });
    }

    const unbilledMinutes = unbilledRow[0]?.totalMinutes ?? 0;
    const unbilledValueCents = BigInt(
      unbilledRow[0]?.totalValueCents ?? "0",
    );
    if (unbilledMinutes > 0) {
      items.push({
        kind: "unbilled_hours",
        title: `${Math.floor(unbilledMinutes / 60)}h unbilled across deals`,
        body: unbilledValueCents > 0n
          ? `€${(Number(unbilledValueCents) / 100).toFixed(2)} ready to invoice`
          : null,
        link: "/time",
        severity: "info",
      });
    }

    return {
      items,
      unbilledMinutes,
      unbilledValueCents,
    };
  });
}
