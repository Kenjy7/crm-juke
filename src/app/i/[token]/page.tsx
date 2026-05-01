import { CreditCard, Download } from "lucide-react";
import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { db } from "@/lib/db";
import { invoices } from "@/lib/db/schema";
import { InvoiceStatusBadge } from "@/features/invoices/components/status-badge";
import { getInvoiceByPublicToken } from "@/features/invoices/queries";
import { computeInvoice } from "@/features/invoices/totals";
import { COUNTRY_NAMES } from "@/lib/countries";
import { formatCents, formatDateString } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function PublicInvoicePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const invoice = await getInvoiceByPublicToken(token);
  if (!invoice) notFound();

  // Best-effort viewed-at — don't block rendering on the update.
  if (!invoice.publicViewedAt) {
    void db
      .update(invoices)
      .set({ publicViewedAt: new Date() })
      .where(eq(invoices.id, invoice.id))
      .catch(() => {});
  }

  const totals = computeInvoice(
    invoice.lines.map((l) => ({
      description: l.description,
      quantity: String(l.quantity),
      unitPrice: (Number(l.unitPriceCents) / 100).toFixed(2),
      vatRate: String(l.vatRate),
    })),
  );

  const ws = invoice.workspace;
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

  const customerLines = invoice.company
    ? [
        invoice.company.name,
        invoice.company.addressLine1,
        invoice.company.addressLine2,
        [invoice.company.postalCode, invoice.company.city]
          .filter(Boolean)
          .join(" ") || null,
        invoice.company.country
          ? COUNTRY_NAMES[invoice.company.country] ??
            invoice.company.country
          : null,
      ].filter(Boolean)
    : [];

  return (
    <div className="bg-muted/20 min-h-screen py-8">
      <div className="mx-auto max-w-3xl space-y-6 px-4">
        <header className="flex items-start justify-between">
          <div>
            <h1 className="font-mono text-3xl font-semibold">
              {invoice.number}
            </h1>
            <div className="mt-2">
              <InvoiceStatusBadge status={invoice.status} />
            </div>
          </div>
          <Button
            variant="outline"
            render={
              <a
                href={`/i/${token}/pdf`}
                target="_blank"
                rel="noreferrer"
              >
                <Download className="size-4" />
                Download PDF
              </a>
            }
          />
        </header>

        {invoice.stripePaymentLinkUrl && invoice.status !== "paid" && (
          <Card className="border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30">
            <CardContent className="flex items-center justify-between gap-4 p-4">
              <div>
                <p className="font-medium">Pay this invoice online</p>
                <p className="text-muted-foreground text-sm">
                  Card, Bancontact, or SEPA — secured by Stripe.
                </p>
              </div>
              <Button
                render={
                  <a
                    href={invoice.stripePaymentLinkUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <CreditCard className="size-4" />
                    Pay {formatCents(invoice.totalCents, invoice.currency)}
                  </a>
                }
              />
            </CardContent>
          </Card>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">From</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {issuerLines.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
              {ws?.issuerVatNumber && (
                <p className="text-muted-foreground font-mono text-xs">
                  {ws.issuerVatNumber}
                </p>
              )}
              {ws?.issuerEmail && (
                <p className="text-muted-foreground text-xs">
                  {ws.issuerEmail}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">To</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              {customerLines.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
              {invoice.company?.vatNumber && (
                <p className="text-muted-foreground font-mono text-xs">
                  {invoice.company.vatNumber}
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Issued</CardTitle>
            </CardHeader>
            <CardContent>
              <p>{formatDateString(invoice.issueDate)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Due</CardTitle>
            </CardHeader>
            <CardContent>
              <p>{formatDateString(invoice.dueDate)}</p>
              {invoice.paymentTerms && (
                <p className="text-muted-foreground text-xs">
                  {invoice.paymentTerms}
                </p>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Total</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="font-mono text-2xl font-semibold tabular-nums">
                {formatCents(invoice.totalCents, invoice.currency)}
              </p>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Lines</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-muted-foreground text-xs">
                <tr className="text-left">
                  <th className="py-2 pr-3 font-medium">Description</th>
                  <th className="py-2 pr-3 font-medium text-right">Qty</th>
                  <th className="py-2 pr-3 font-medium text-right">
                    Unit price
                  </th>
                  <th className="py-2 pr-3 font-medium text-right">VAT %</th>
                  <th className="py-2 pr-3 font-medium text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {invoice.lines.map((l, i) => {
                  const t = totals.lines[i];
                  return (
                    <tr key={l.id} className="border-border/60 border-t">
                      <td className="py-2 pr-3">{l.description}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {Number(l.quantity)}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {formatCents(l.unitPriceCents, invoice.currency)}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        {Number(l.vatRate)}%
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums font-medium">
                        {t ? formatCents(t.totalCents, invoice.currency) : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>

        {ws?.issuerIban && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Bank transfer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-mono">{ws.issuerIban}</p>
              {ws.issuerBic && (
                <p className="text-muted-foreground font-mono text-xs">
                  BIC: {ws.issuerBic}
                </p>
              )}
              <p className="text-muted-foreground text-xs">
                Reference: {invoice.number}
              </p>
            </CardContent>
          </Card>
        )}

        {invoice.notes && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Notes</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground whitespace-pre-wrap text-sm">
                {invoice.notes}
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
