import Link from "next/link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { CompanyOption } from "@/features/companies/components/company-combobox";
import type { ContactSelectOption } from "@/features/contacts/queries";
import type { DealSelectOption } from "@/features/deals/queries";
import type { MemberSelectOption } from "@/features/members/queries";
import { TaskRowActions } from "@/features/tasks/components/task-row-actions";
import { TaskToggle } from "@/features/tasks/components/task-toggle";
import type { TaskListItem } from "@/features/tasks/queries";
import { formatDateString } from "@/lib/format";
import { cn } from "@/lib/utils";

export function TasksList({
  rows,
  companies,
  contacts,
  deals,
  members,
}: {
  rows: TaskListItem[];
  companies: CompanyOption[];
  contacts: ContactSelectOption[];
  deals: DealSelectOption[];
  members: MemberSelectOption[];
}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const memberMap = new Map(members.map((m) => [m.id, m.label]));

  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-10" />
            <TableHead>Title</TableHead>
            <TableHead>Linked to</TableHead>
            <TableHead>Assignee</TableHead>
            <TableHead>Due</TableHead>
            <TableHead className="w-12" />
          </TableRow>
        </TableHeader>
        <TableBody>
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
              const overdue =
                !task.completed && due && due.getTime() < today.getTime();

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
                <TableRow
                  key={task.id}
                  className={cn(task.completed && "opacity-60")}
                >
                  <TableCell>
                    <TaskToggle
                      id={task.id}
                      initialCompleted={task.completed}
                    />
                  </TableCell>
                  <TableCell
                    className={cn(
                      "font-medium",
                      task.completed && "line-through",
                    )}
                  >
                    {task.title}
                    {task.description && (
                      <div className="text-muted-foreground mt-0.5 text-xs font-normal">
                        {task.description}
                      </div>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {linkedHref && linkedLabel ? (
                      <Link
                        href={linkedHref}
                        className="hover:text-foreground hover:underline"
                      >
                        {linkedLabel}
                      </Link>
                    ) : (
                      "—"
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {task.assigneeId
                      ? (memberMap.get(task.assigneeId) ?? "—")
                      : "—"}
                  </TableCell>
                  <TableCell
                    className={cn(
                      "text-muted-foreground text-sm",
                      overdue && "text-destructive font-medium",
                    )}
                  >
                    {formatDateString(task.dueDate) ?? "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    <TaskRowActions
                      task={task}
                      companies={companies}
                      contacts={contacts}
                      deals={deals}
                      members={members}
                    />
                  </TableCell>
                </TableRow>
              );
            },
          )}
        </TableBody>
      </Table>
    </div>
  );
}
