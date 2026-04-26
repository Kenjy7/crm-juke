import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { TaskListItem } from "@/features/tasks/queries";
import { formatDateString } from "@/lib/format";
import { cn } from "@/lib/utils";

export function UpcomingTasks({ rows }: { rows: TaskListItem[] }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="text-base">Upcoming tasks</CardTitle>
        <Link
          href="/tasks"
          className="text-muted-foreground hover:text-foreground text-xs"
        >
          View all
        </Link>
      </CardHeader>
      <CardContent className="flex-1">
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No tasks due in the next 7 days.
          </p>
        ) : (
          <ul className="divide-y">
            {rows.map(
              ({
                task,
                contactFirstName,
                contactLastName,
                companyName,
                dealTitle,
              }) => {
                const due = task.dueDate
                  ? new Date(task.dueDate + "T00:00:00")
                  : null;
                const overdue = due && due.getTime() < today.getTime();
                const linkedHref = task.dealId
                  ? `/deals/${task.dealId}`
                  : task.contactId
                    ? `/contacts/${task.contactId}`
                    : task.companyId
                      ? `/companies/${task.companyId}`
                      : null;
                const linkedLabel = task.dealId
                  ? dealTitle
                  : task.contactId
                    ? [contactFirstName, contactLastName]
                        .filter(Boolean)
                        .join(" ")
                    : companyName;

                return (
                  <li
                    key={task.id}
                    className="flex items-center justify-between gap-4 py-2.5 text-sm first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{task.title}</div>
                      {linkedHref && linkedLabel && (
                        <Link
                          href={linkedHref}
                          className="text-muted-foreground hover:text-foreground truncate text-xs"
                        >
                          {linkedLabel}
                        </Link>
                      )}
                    </div>
                    <span
                      className={cn(
                        "text-muted-foreground shrink-0 text-xs",
                        overdue && "text-destructive font-medium",
                      )}
                    >
                      {formatDateString(task.dueDate) ?? "—"}
                    </span>
                  </li>
                );
              },
            )}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
