import "server-only";
import { aliasedTable, and, asc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { companies, contacts, deals, tasks } from "@/lib/db/schema";

export type TaskStatusFilter = "open" | "completed" | "all";

export async function listTasks(
  opts: { status?: TaskStatusFilter; assigneeId?: string | null } = {},
) {
  const user = await requireUser();
  const c = aliasedTable(contacts, "c");

  const status = opts.status ?? "all";
  const statusFilter =
    status === "open"
      ? eq(tasks.completed, false)
      : status === "completed"
        ? eq(tasks.completed, true)
        : undefined;

  const assigneeFilter =
    opts.assigneeId === undefined
      ? undefined
      : opts.assigneeId === null
        ? undefined
        : eq(tasks.assigneeId, opts.assigneeId);

  const filter =
    statusFilter && assigneeFilter
      ? and(statusFilter, assigneeFilter)
      : (statusFilter ?? assigneeFilter);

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
      .where(filter)
      .orderBy(asc(tasks.completed), asc(tasks.dueDate), asc(tasks.createdAt)),
  );
}

export type TaskListItem = Awaited<ReturnType<typeof listTasks>>[number];

export async function listTasksForSelect() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select({
        id: tasks.id,
        title: tasks.title,
        completed: tasks.completed,
      })
      .from(tasks)
      .orderBy(asc(tasks.completed), asc(tasks.dueDate)),
  );
}

export type TaskSelectOption = Awaited<
  ReturnType<typeof listTasksForSelect>
>[number];

export async function getTask(id: string) {
  const user = await requireUser();
  const rows = await withRLS(user.id, (tx) =>
    tx.select().from(tasks).where(eq(tasks.id, id)).limit(1),
  );
  return rows[0] ?? null;
}
