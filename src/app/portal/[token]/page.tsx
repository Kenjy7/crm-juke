import { eq } from "drizzle-orm";
import { ArrowRight, FileText, Receipt } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getCompanyPortal } from "@/features/invoices/queries";
import { db } from "@/lib/db";
import { companies } from "@/lib/db/schema";
import { formatCents, formatDateString } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function CustomerPortalPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const portal = await getCompanyPortal(token);
  if (!portal) notFound();

  void db
    .update(companies)
    .set({ portalLastViewedAt: new Date() })
    .where(eq(companies.id, portal.company.id))
    .catch(() => {});

  const totalOutstanding = portal.invoices
    .filter((i) => i.status === "sent" || i.status === "overdue")
    .reduce((sum, i) => sum + i.totalCents, 0n);

  return (
    <div className="bg-muted/20 min-h-screen py-8">
      <div className="mx-auto max-w-4xl space-y-6 px-4">
        <header>
          <p className="text-muted-foreground text-sm">
            {portal.workspace?.issuerLegalName ??
              portal.workspace?.name ??
              "Portal"}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            {portal.company.name}
          </h1>
        </header>

        {totalOutstanding > 0n && (
          <Card className="border-amber-300 bg-amber-50 dark:bg-amber-950/30">
            <CardContent className="p-4">
              <p className="text-sm font-medium">
                Outstanding balance:{" "}
                <span className="font-mono">
                  {formatCents(totalOutstanding, "EUR")}
                </span>
              </p>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Receipt className="size-4" />
              Invoices
              <span className="text-muted-foreground text-xs font-normal">
                {portal.invoices.length}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {portal.invoices.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No invoices yet.
              </p>
            ) : (
              <ul className="divide-border/60 divide-y rounded-md border">
                {portal.invoices.map((inv) => (
                  <li
                    key={inv.id}
                    className="flex items-center gap-4 px-3 py-2 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-mono font-medium">{inv.number}</p>
                      <p className="text-muted-foreground text-xs">
                        Issued {formatDateString(inv.issueDate)} · Due{" "}
                        {formatDateString(inv.dueDate)}
                      </p>
                    </div>
                    <Badge
                      variant={
                        inv.status === "paid"
                          ? "default"
                          : inv.status === "overdue"
                            ? "destructive"
                            : "outline"
                      }
                    >
                      {inv.status}
                    </Badge>
                    <span className="font-mono tabular-nums w-28 text-right">
                      {formatCents(inv.totalCents, inv.currency)}
                    </span>
                    {inv.publicToken ? (
                      <Link
                        href={`/i/${inv.publicToken}`}
                        className="hover:underline text-sm flex items-center gap-1"
                      >
                        View <ArrowRight className="size-3" />
                      </Link>
                    ) : (
                      <span className="text-muted-foreground text-xs">
                        no link
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="size-4" />
              Quotes
              <span className="text-muted-foreground text-xs font-normal">
                {portal.quotes.length}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            {portal.quotes.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                No quotes yet.
              </p>
            ) : (
              <ul className="divide-border/60 divide-y rounded-md border">
                {portal.quotes.map((q) => (
                  <li
                    key={q.id}
                    className="flex items-center gap-4 px-3 py-2 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-mono font-medium">{q.number}</p>
                      {q.title && (
                        <p className="text-muted-foreground truncate text-xs">
                          {q.title}
                        </p>
                      )}
                      <p className="text-muted-foreground text-xs">
                        Issued {formatDateString(q.issueDate)}
                        {q.validUntil && ` · Valid until ${formatDateString(q.validUntil)}`}
                      </p>
                    </div>
                    <Badge variant="outline">{q.status}</Badge>
                    <span className="font-mono tabular-nums w-28 text-right">
                      {formatCents(q.totalCents, q.currency)}
                    </span>
                    {q.publicToken ? (
                      <Link
                        href={`/q/${q.publicToken}`}
                        className="hover:underline text-sm flex items-center gap-1"
                      >
                        View <ArrowRight className="size-3" />
                      </Link>
                    ) : (
                      <span className="text-muted-foreground text-xs">
                        no link
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
