import Link from "next/link";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { QuoteStatusBadge } from "@/features/quotes/components/status-badge";
import { formatCents, formatDateString } from "@/lib/format";
import type { QuoteStatus } from "@/features/quotes/schemas";

type Row = {
  id: string;
  number: string;
  title: string | null;
  status: QuoteStatus;
  currency: string;
  issueDate: string;
  validUntil: string | null;
  totalCents: bigint;
  companyId: string | null;
  companyName: string | null;
  dealId: string | null;
  dealTitle: string | null;
};

export function QuotesTable({ rows }: { rows: Row[] }) {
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
            <TableHead>Valid until</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((q) => (
            <TableRow key={q.id}>
              <TableCell className="font-medium">
                <Link href={`/quotes/${q.id}`} className="hover:underline">
                  {q.number}
                </Link>
              </TableCell>
              <TableCell>
                <QuoteStatusBadge status={q.status} />
              </TableCell>
              <TableCell className="text-muted-foreground">
                {q.companyId && q.companyName ? (
                  <Link
                    href={`/companies/${q.companyId}`}
                    className="hover:text-foreground hover:underline"
                  >
                    {q.companyName}
                  </Link>
                ) : (
                  "—"
                )}
              </TableCell>
              <TableCell className="text-muted-foreground max-w-xs truncate">
                {q.title ?? "—"}
              </TableCell>
              <TableCell className="text-right font-mono tabular-nums">
                {formatCents(q.totalCents, q.currency)}
              </TableCell>
              <TableCell className="text-muted-foreground text-sm">
                {formatDateString(q.issueDate) ?? "—"}
              </TableCell>
              <TableCell className="text-muted-foreground text-sm">
                {formatDateString(q.validUntil) ?? "—"}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
