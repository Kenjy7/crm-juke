import Link from "next/link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  TicketPriorityBadge,
  TicketStatusBadge,
} from "@/features/tickets/components/ticket-badges";
import { TicketRowActions } from "@/features/tickets/components/ticket-row-actions";
import type { TicketRow } from "@/features/tickets/queries";
import { formatDate, formatDateString } from "@/lib/format";

export function TicketsTable({
  rows,
  memberLabels,
}: {
  rows: TicketRow[];
  memberLabels: Record<string, string>;
}) {
  const today = new Date().toISOString().slice(0, 10);

  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="w-16">#</TableHead>
            <TableHead>Subject</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Priority</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Assignee</TableHead>
            <TableHead>Due</TableHead>
            <TableHead>Last activity</TableHead>
            <TableHead className="w-10" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((t) => {
            const person =
              [t.contactFirstName, t.contactLastName]
                .filter(Boolean)
                .join(" ") || null;
            const overdue =
              t.dueDate !== null &&
              t.dueDate < today &&
              t.status !== "resolved" &&
              t.status !== "closed";

            return (
              <TableRow key={t.id}>
                <TableCell className="text-muted-foreground font-mono text-xs tabular-nums">
                  {t.number}
                </TableCell>
                <TableCell className="max-w-sm font-medium">
                  <Link
                    href={`/tickets/${t.id}`}
                    className="line-clamp-1 hover:underline"
                  >
                    {t.subject}
                  </Link>
                </TableCell>
                <TableCell>
                  <TicketStatusBadge status={t.status} />
                </TableCell>
                <TableCell>
                  <TicketPriorityBadge priority={t.priority} />
                </TableCell>
                <TableCell className="text-muted-foreground max-w-[12rem] truncate text-sm">
                  {t.contactId && person ? (
                    <Link
                      href={`/contacts/${t.contactId}`}
                      className="hover:text-foreground hover:underline"
                    >
                      {person}
                    </Link>
                  ) : t.companyId && t.companyName ? (
                    <Link
                      href={`/companies/${t.companyId}`}
                      className="hover:text-foreground hover:underline"
                    >
                      {t.companyName}
                    </Link>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground max-w-[12rem] truncate text-sm">
                  {t.assigneeId
                    ? (memberLabels[t.assigneeId] ?? "Unknown")
                    : "Unassigned"}
                </TableCell>
                <TableCell
                  className={
                    overdue
                      ? "text-sm font-medium text-rose-700 dark:text-rose-400"
                      : "text-muted-foreground text-sm"
                  }
                >
                  {formatDateString(t.dueDate) ?? "—"}
                </TableCell>
                <TableCell className="text-muted-foreground text-sm">
                  {formatDate(t.lastMessageAt)}
                </TableCell>
                <TableCell>
                  <TicketRowActions id={t.id} number={t.number} />
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
