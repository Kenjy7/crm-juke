import { ArrowLeft, Download, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ActivityTimeline } from "@/features/activity/components/activity-timeline";
import { listActivitiesFor } from "@/features/activity/queries";
import { AttachmentsCard } from "@/features/attachments/components/attachments-card";
import { listAttachmentsFor } from "@/features/attachments/queries";
import { isStorageConfigured } from "@/lib/supabase/admin";
import { ConvertFromQuoteButton } from "@/features/invoices/components/convert-from-quote-button";
import { EntityTags } from "@/features/tags/components/entity-tags";
import { QuoteDeleteButton } from "@/features/quotes/components/quote-delete-button";
import { QuoteSendButton } from "@/features/quotes/components/quote-send-button";
import { QuoteShareButton } from "@/features/quotes/components/quote-share-button";
import { QuoteStatusBadge } from "@/features/quotes/components/status-badge";
import { QuoteStatusMenu } from "@/features/quotes/components/quote-status-menu";
import { getQuote } from "@/features/quotes/queries";
import { computeQuote } from "@/features/quotes/totals";
import { suggestVatRate } from "@/features/quotes/vat";
import { COUNTRY_NAMES } from "@/lib/countries";
import { canCurrentUserSendEmail } from "@/features/mail-accounts/queries";
import { env } from "@/env";
import { formatCents, formatDateString } from "@/lib/format";

export default async function QuoteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const quote = await getQuote(id);
  if (!quote) notFound();

  const [activities, attachments] = await Promise.all([
    listActivitiesFor("quote", quote.id),
    listAttachmentsFor("quote", quote.id),
  ]);

  const totals = computeQuote(
    quote.lines.map((l) => ({
      description: l.description,
      quantity: String(l.quantity),
      unitPrice: (Number(l.unitPriceCents) / 100).toFixed(2),
      vatRate: String(l.vatRate),
    })),
  );

  const suggestion = quote.workspace
    ? suggestVatRate(quote.workspace, quote.company)
    : null;

  const customerAddress = quote.company
    ? [
        quote.company.addressLine1,
        quote.company.addressLine2,
        [quote.company.postalCode, quote.company.city]
          .filter(Boolean)
          .join(" "),
        quote.company.country
          ? COUNTRY_NAMES[quote.company.country] ?? quote.company.country
          : null,
      ].filter(Boolean)
    : [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 mb-2"
          render={<Link href="/quotes" />}
        >
          <ArrowLeft className="size-4" />
          All quotes
        </Button>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-3">
              <h1 className="font-mono text-3xl font-semibold tracking-tight">
                {quote.number}
              </h1>
              <QuoteStatusBadge status={quote.status} />
            </div>
            {quote.title && (
              <p className="text-muted-foreground text-sm">{quote.title}</p>
            )}
            <div className="pt-1">
              <EntityTags entity="quote" entityId={quote.id} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              render={
                <a href={`/quotes/${quote.id}/pdf`} target="_blank">
                  <Download className="size-4" />
                  Download PDF
                </a>
              }
            />
            <Button
              variant="outline"
              size="sm"
              render={<Link href={`/quotes/${quote.id}/edit`} />}
            >
              <Pencil className="size-4" />
              Edit
            </Button>
            <QuoteShareButton
              quoteId={quote.id}
              initialToken={quote.publicToken}
              publicViewedAt={quote.publicViewedAt}
              baseUrl={env.NEXT_PUBLIC_APP_URL}
            />
            <QuoteSendButton
              quoteId={quote.id}
              quoteNumber={quote.number}
              defaultTo={quote.contact?.email ?? ""}
              defaultSubject={
                quote.title
                  ? `${quote.title} — ${quote.number}`
                  : `Quote ${quote.number}`
              }
              defaultBody={`Hi${
                quote.contact?.firstName ? ` ${quote.contact.firstName}` : ""
              },\n\nPlease find attached our quote ${quote.number}.${
                quote.publicToken
                  ? `\n\nYou can also view and accept it online: ${env.NEXT_PUBLIC_APP_URL}/q/${quote.publicToken}`
                  : ""
              }\n\nLet us know if you have any questions.\n\nKind regards`}
              emailConfigured={await canCurrentUserSendEmail()}
            />
            <QuoteStatusMenu id={quote.id} current={quote.status} />
            <ConvertFromQuoteButton
              quoteId={quote.id}
              disabled={
                quote.status === "rejected" || quote.status === "expired"
              }
            />
            <QuoteDeleteButton id={quote.id} />
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Customer</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {quote.company ? (
              <Link
                href={`/companies/${quote.company.id}`}
                className="font-medium hover:underline"
              >
                {quote.company.name}
              </Link>
            ) : (
              <p className="text-muted-foreground">No customer attached.</p>
            )}
            {quote.company?.vatNumber && (
              <p className="text-muted-foreground font-mono text-xs">
                {quote.company.vatNumber}
              </p>
            )}
            {customerAddress.length > 0 && (
              <address className="text-muted-foreground not-italic">
                {customerAddress.map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </address>
            )}
            {quote.contact && (
              <Link
                href={`/contacts/${quote.contact.id}`}
                className="text-muted-foreground hover:text-foreground block hover:underline"
              >
                Attn: {[quote.contact.firstName, quote.contact.lastName]
                  .filter(Boolean)
                  .join(" ")}
              </Link>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Dates</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <DetailRow
              label="Issued"
              value={formatDateString(quote.issueDate)}
            />
            <DetailRow
              label="Valid until"
              value={formatDateString(quote.validUntil)}
            />
            {quote.sentAt && (
              <DetailRow label="Sent" value={formatDateString(
                quote.sentAt.toISOString().slice(0, 10),
              )} />
            )}
            {quote.acceptedAt && (
              <DetailRow
                label="Accepted"
                value={formatDateString(
                  quote.acceptedAt.toISOString().slice(0, 10),
                )}
              />
            )}
            {quote.deal && (
              <DetailRow
                label="Deal"
                value={
                  <Link
                    href={`/deals/${quote.deal.id}`}
                    className="hover:underline"
                  >
                    {quote.deal.title}
                  </Link>
                }
              />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">BTW logic</CardTitle>
          </CardHeader>
          <CardContent className="text-muted-foreground text-sm">
            {suggestion ? suggestion.note : "—"}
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
                <th className="py-2 pr-3 font-medium text-right">Subtotal</th>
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
                        ? formatCents(t.subtotalCents, quote.currency)
                        : "—"}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums font-medium">
                      {t
                        ? formatCents(t.totalCents, quote.currency)
                        : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-border/60 border-t">
                <td colSpan={4} className="py-2 pr-3 text-right font-medium">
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
                    colSpan={4}
                    className="text-muted-foreground py-1 pr-3 text-right text-xs"
                  >
                    VAT {b.rate}% on {formatCents(b.baseCents, quote.currency)}
                  </td>
                  <td />
                  <td className="py-1 pr-3 text-right tabular-nums">
                    {formatCents(b.vatCents, quote.currency)}
                  </td>
                </tr>
              ))}
              <tr className="border-border/60 border-t font-semibold">
                <td colSpan={4} className="py-2 pr-3 text-right">
                  Total
                </td>
                <td />
                <td className="py-2 pr-3 text-right tabular-nums">
                  {formatCents(quote.totalCents, quote.currency)}
                </td>
              </tr>
            </tfoot>
          </table>
        </CardContent>
      </Card>

      {quote.notes && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground whitespace-pre-wrap text-sm">
              {quote.notes}
            </p>
          </CardContent>
        </Card>
      )}

      <AttachmentsCard
        entity="quote"
        entityId={quote.id}
        attachments={attachments}
        storageConfigured={isStorageConfigured()}
      />

      <ActivityTimeline activities={activities} />
    </div>
  );
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right">{value || "—"}</span>
    </div>
  );
}
