import { CheckSquare, Plus } from "lucide-react";
import { FilterTabs } from "@/components/app/filter-tabs";
import { Button } from "@/components/ui/button";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { listContactsForSelect } from "@/features/contacts/queries";
import { listDealsForSelect } from "@/features/deals/queries";
import { TaskFormDialog } from "@/features/tasks/components/task-form-dialog";
import { TasksList } from "@/features/tasks/components/tasks-list";
import { listTasks, type TaskStatusFilter } from "@/features/tasks/queries";

const STATUS_VALUES: TaskStatusFilter[] = ["open", "completed", "all"];
const isStatus = (v: string | undefined): v is TaskStatusFilter =>
  STATUS_VALUES.includes(v as TaskStatusFilter);

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const params = await searchParams;
  const status: TaskStatusFilter = isStatus(params.status)
    ? params.status
    : "open";

  const [allRows, rows, companies, contacts, deals] = await Promise.all([
    listTasks(),
    listTasks({ status }),
    listCompaniesForSelect(),
    listContactsForSelect(),
    listDealsForSelect(),
  ]);

  const open = allRows.filter((r) => !r.task.completed).length;
  const done = allRows.length - open;

  const noLinkedYet =
    companies.length === 0 && contacts.length === 0 && deals.length === 0;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">Tasks</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {open} open · {done} completed
          </p>
        </div>
        <TaskFormDialog
          mode="create"
          companies={companies}
          contacts={contacts}
          deals={deals}
        >
          <Button disabled={noLinkedYet}>
            <Plus className="size-4" />
            New task
          </Button>
        </TaskFormDialog>
      </div>

      {allRows.length > 0 && (
        <FilterTabs
          active={status}
          items={[
            {
              value: "open",
              label: "Open",
              href: "/tasks",
              count: open,
            },
            {
              value: "completed",
              label: "Completed",
              href: "/tasks?status=completed",
              count: done,
            },
            {
              value: "all",
              label: "All",
              href: "/tasks?status=all",
              count: allRows.length,
            },
          ]}
        />
      )}

      {noLinkedYet ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-16 text-center">
          <div className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-full">
            <CheckSquare className="size-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-medium">No tasks yet</h2>
            <p className="text-muted-foreground text-sm">
              Tasks must be linked to a contact, company, or deal — add one of
              those first.
            </p>
          </div>
        </div>
      ) : allRows.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed py-16 text-center">
          <div className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-full">
            <CheckSquare className="size-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-medium">No tasks yet</h2>
            <p className="text-muted-foreground text-sm">
              Add a follow-up to stay on top of next steps.
            </p>
          </div>
          <TaskFormDialog
            mode="create"
            companies={companies}
            contacts={contacts}
            deals={deals}
          >
            <Button variant="outline">
              <Plus className="size-4" />
              Add your first task
            </Button>
          </TaskFormDialog>
        </div>
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed py-12 text-center text-sm">
          No {status === "open" ? "open" : status === "completed" ? "completed" : ""} tasks.
        </p>
      ) : (
        <TasksList
          rows={rows}
          companies={companies}
          contacts={contacts}
          deals={deals}
        />
      )}
    </div>
  );
}
