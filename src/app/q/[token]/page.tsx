import { CheckCircle2, Download, XCircle } from "lucide-react";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PublicQuoteResponse } from "@/features/quotes/components/public-quote-response";
import { QuoteStatusBadge } from "@/features/quotes/components/status-badge";
import { getQuoteByPublicToken } from "@/features/quotes/queries";
import { computeQuote } from "@/features/quotes/totals";
import { COUNTRY_NAMES } from "@/lib/countries";
import { formatCents, formatDateString } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function PublicQuotePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const quote = await getQuoteByPublicToken(token);
  if (!quote) notFound();

  const totals = computeQuote(
    quote.lines.map((l) => ({
      description: l.description,
      quantity: String(l.quantity),
      unitPrice: (Number(l.unitPriceCents) / 100).toFixed(2),
      vatRate: String(l.vatRate),
    })),
  );

  const ws = quote.workspace;
  const issuerLines = ws
    ? [
        ws.issuerLegalName ?? ws.name,
        ws.issuerAddressLine1,
        ws.issuerAddressLine2,
        [ws.issuerPostalCode, ws.issuerCity].filter(Boolean).join(" ") || null,
        ws.issuerCountry
          ? COUNTRY_NAMES[ws.issuerCountry] ?? ws.issuerCountry
          : null,
      ].filter(Boolean)
    : [];

  const customerLines = quote.company
    ? [
        quote.company.name,
        quote.company.addressLine1,
        quote.company.addressLine2,
        [quote.company.postalCode, quote.company.city]
          .filter(Boolean)
          .join(" ") || null,
        quote.company.country
          ? COUNTRY_NAMES[quote.company.country] ?? quote.company.country
          : null,
      ].filter(Boolean)
    : [];

  const isFinal =
    quote.status === "accepted" ||
    quote.status === "rejected" ||
    quote.status === "expired";

  return (
    <div className="bg-muted/30 min-h-svh py-10">
      <div className="mx-auto max-w-3xl px-4 space-y-6">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              {ws?.issuerLegalName ?? ws?.name}
            </h1>
            <p className="text-muted-foreground text-sm">Quote {quote.number}</p>
          </div>
          <QuoteStatusBadge status={quote.status} />
        </header>

        {quote.status === "accepted" && (
          <div className="bg-emerald-50 dark:bg-emerald-950/20 border-emerald-500/20 flex items-center gap-3 rounded-lg border p-4">
            <CheckCircle2 className="text-emerald-600 dark:text-emerald-400 size-5 shrink-0" />
            <div>
              <p className="font-medium text-emerald-900 dark:text-emerald-100">
                Accepted
              </p>
              {quote.acceptedAt && (
                <p className="text-emerald-700 dark:text-emerald-300 text-xs">
                  on{" "}
                  {formatDateString(
                    quote.acceptedAt.toISOString().slice(0, 10),
                  )}
                </p>
              )}
            </div>
          </div>
        )}
        {quote.status === "rejected" && (
          <div className="bg-rose-50 dark:bg-rose-950/20 border-rose-500/20 flex items-center gap-3 rounded-lg border p-4">
            <XCircle className="text-rose-600 dark:text-rose-400 size-5 shrink-0" />
            <div>
              <p className="font-medium text-rose-900 dark:text-rose-100">
                Declined
              </p>
              {quote.rejectedAt && (
                <p className="text-rose-700 dark:text-rose-300 text-xs">
                  on{" "}
                  {formatDateString(
                    quote.rejectedAt.toISOString().slice(0, 10),
                  )}
                </p>
              )}
            </div>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              <span>{quote.title ?? `Quote ${quote.number}`}</span>
              <Button
                variant="outline"
                size="sm"
                render={
                  <a href={`/q/${token}/pdf`} target="_blank">
                    <Download className="size-4" />
                    PDF
                  </a>
                }
              />
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6 text-sm">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <div>
                <p className="text-muted-foreground text-xs uppercase tracking-wider">
                  From
                </p>
                {issuerLines.map((line, i) => (
                  <p key={i} className={i === 0 ? "font-medium" : ""}>
                    {line}
                  </p>
                ))}
                {ws?.issuerVatNumber && (
                  <p className="text-muted-foreground font-mono text-xs">
                    VAT: {ws.issuerVatNumber}
                  </p>
                )}
              </div>
              <div>
                <p className="text-muted-foreground text-xs uppercase tracking-wider">
                  Bill to
                </p>
                {customerLines.length > 0 ? (
                  customerLines.map((line, i) => (
                    <p key={i} className={i === 0 ? "font-medium" : ""}>
                      {line}
                    </p>
                  ))
                ) : (
                  <p className="text-muted-foreground">—</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 border-t pt-4 text-xs">
              <div>
                <p className="text-muted-foreground uppercase tracking-wider">
                  Issued
                </p>
                <p>{formatDateString(quote.issueDate)}</p>
              </div>
              {quote.validUntil && (
                <div>
                  <p className="text-muted-foreground uppercase tracking-wider">
                    Valid until
                  </p>
                  <p>{formatDateString(quote.validUntil)}</p>
                </div>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-muted-foreground border-b text-xs">
                  <tr className="text-left">
                    <th className="py-2 pr-3 font-medium">Description</th>
                    <th className="py-2 pr-3 font-medium text-right">Qty</th>
                    <th className="py-2 pr-3 font-medium text-right">
                      Unit
                    </th>
                    <th className="py-2 pr-3 font-medium text-right">VAT</th>
                    <th className="py-2 pr-3 font-medium text-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {quote.lines.map((l, i) => {
                    const t = totals.lines[i];
                    return (
                      <tr key={l.id} className="border-border/60 border-t">
                        <td className="py-2 pr-3">{l.description}</td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {Number(l.quantity)}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {formatCents(l.unitPriceCents, quote.currency)}
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {Number(l.vatRate)}%
                        </td>
                        <td className="py-2 pr-3 text-right tabular-nums">
                          {t
                            ? formatCents(t.totalCents, quote.currency)
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t">
                    <td colSpan={3} className="py-2 pr-3 text-right font-medium">
                      Subtotal
                    </td>
                    <td />
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {formatCents(quote.subtotalCents, quote.currency)}
                    </td>
                  </tr>
                  {totals.vatByRate.map((b) => (
                    <tr key={b.rate}>
                      <td
                        colSpan={3}
                        className="text-muted-foreground py-1 pr-3 text-right text-xs"
                      >
                        VAT {b.rate}%
                      </td>
                      <td />
                      <td className="py-1 pr-3 text-right tabular-nums">
                        {formatCents(b.vatCents, quote.currency)}
                      </td>
                    </tr>
                  ))}
                  <tr className="border-t font-semibold">
                    <td colSpan={3} className="py-2 pr-3 text-right">
                      Total
                    </td>
                    <td />
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {formatCents(quote.totalCents, quote.currency)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {quote.notes && (
              <div className="border-t pt-4">
                <p className="text-muted-foreground text-xs uppercase tracking-wider mb-1">
                  Notes
                </p>
                <p className="whitespace-pre-wrap">{quote.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {!isFinal && <PublicQuoteResponse token={token} />}

        {ws?.quoteFooterNote && (
          <p className="text-muted-foreground text-center text-xs">
            {ws.quoteFooterNote}
          </p>
        )}
      </div>
    </div>
  );
}
