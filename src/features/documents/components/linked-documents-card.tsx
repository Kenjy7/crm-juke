import { FileText, Receipt } from "lucide-react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { HistoryItem } from "@/features/history/queries";
import { InvoiceStatusBadge } from "@/features/invoices/components/status-badge";
import { QuoteStatusBadge } from "@/features/quotes/components/status-badge";
import { formatCents } from "@/lib/format";

const dateFmt = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

type DocumentItem = Extract<HistoryItem, { type: "quote" | "invoice" }>;

/** Quotes and invoices issued to this customer, newest first. */
export function LinkedDocumentsCard({ items }: { items: HistoryItem[] }) {
  const documents = items.filter(
    (i): i is DocumentItem => i.type === "quote" || i.type === "invoice",
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          Quotes &amp; invoices{" "}
          {documents.length > 0 && (
            <span className="text-muted-foreground text-xs font-normal">
              ({documents.length})
            </span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {documents.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No quotes or invoices for this customer yet.
          </p>
        ) : (
          <ul className="divide-border/60 divide-y rounded-md border">
            {documents.map((d) => {
              const Icon = d.type === "quote" ? FileText : Receipt;
              return (
                <li
                  key={`${d.type}-${d.id}`}
                  className="flex items-center gap-3 px-3 py-2 text-sm"
                >
                  <Icon className="text-muted-foreground size-4 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/${d.type === "quote" ? "quotes" : "invoices"}/${d.id}`}
                      className="truncate font-medium hover:underline"
                    >
                      {d.type === "quote" ? "Quote" : "Invoice"} {d.number}
                      {d.title ? ` — ${d.title}` : ""}
                    </Link>
                    <p className="text-muted-foreground text-xs">
                      {dateFmt.format(d.at)} ·{" "}
                      {formatCents(d.totalCents, d.currency)}
                    </p>
                  </div>
                  {d.type === "quote" ? (
                    <QuoteStatusBadge status={d.status} />
                  ) : (
                    <InvoiceStatusBadge status={d.status} />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
