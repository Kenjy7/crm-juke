import Link from "next/link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { InvoiceStatusBadge } from "@/features/invoices/components/status-badge";
import { formatCents, formatDateString } from "@/lib/format";
import type { InvoiceStatus } from "@/features/invoices/schemas";

type Row = {
  id: string;
  number: string;
  title: string | null;
  status: InvoiceStatus;
  currency: string;
  issueDate: string;
  dueDate: string;
  totalCents: bigint;
  paidAt: Date | null;
  companyId: string | null;
  companyName: string | null;
  dealId: string | null;
  dealTitle: string | null;
  quoteId: string | null;
  quoteNumber: string | null;
};

function isOverdue(row: Row): boolean {
  if (row.status !== "sent") return false;
  if (!row.dueDate) return false;
  const due = new Date(row.dueDate + "T00:00:00");
  return due.getTime() < Date.now();
}

export function InvoicesTable({ rows }: { rows: Row[] }) {
  return (
    <div className="rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Number</TableHead>
            <TableHead>Status</TableHead>
            <TableHead>Customer</TableHead>
            <TableHead>Title</TableHead>
            <TableHead className="text-right">Total</TableHead>
            <TableHead>Issued</TableHead>
            <TableHead>Due</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => {
            const overdue = isOverdue(r);
            return (
              <TableRow key={r.id}>
                <TableCell className="font-medium">
                  <Link href={`/invoices/${r.id}`} className="hover:underline">
                    {r.number}
                  </Link>
                  {r.quoteId && r.quoteNumber && (
                    <span className="text-muted-foreground ml-2 text-xs">
                      from {r.quoteNumber}
                    </span>
                  )}
                </TableCell>
                <TableCell>
                  <InvoiceStatusBadge
                    status={overdue ? "overdue" : r.status}
                  />
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {r.companyId && r.companyName ? (
                    <Link
                      href={`/companies/${r.companyId}`}
                      className="hover:text-foreground hover:underline"
                    >
                      {r.companyName}
                    </Link>
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell className="text-muted-foreground max-w-xs truncate">
                  {r.title ?? "—"}
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">
                  {formatCents(r.totalCents, r.currency)}
                </TableCell>
                <TableCell className="text-muted-foreground text-sm">
                  {formatDateString(r.issueDate) ?? "—"}
                </TableCell>
                <TableCell
                  className={
                    overdue
                      ? "text-rose-700 dark:text-rose-400 text-sm font-medium"
                      : "text-muted-foreground text-sm"
                  }
                >
                  {formatDateString(r.dueDate) ?? "—"}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
