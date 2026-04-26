import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCents } from "@/lib/format";

type Row = {
  id: string;
  name: string;
  deals: number;
  valueCents: bigint;
};

export function TopCustomers({
  rows,
  currency,
}: {
  rows: Row[];
  currency: string;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Top customers by deal value</CardTitle>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No companies with deals yet.
          </p>
        ) : (
          <ol className="divide-border/60 divide-y">
            {rows.map((row, i) => (
              <li
                key={row.id}
                className="grid grid-cols-[1.5rem_1fr_5rem_8rem] items-center gap-3 py-2 text-sm"
              >
                <span className="text-muted-foreground tabular-nums">
                  {i + 1}.
                </span>
                <Link
                  href={`/companies/${row.id}`}
                  className="hover:underline truncate font-medium"
                >
                  {row.name}
                </Link>
                <span className="text-muted-foreground text-right text-xs">
                  {row.deals} {row.deals === 1 ? "deal" : "deals"}
                </span>
                <span className="font-mono text-right tabular-nums">
                  {formatCents(row.valueCents, currency)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
}
