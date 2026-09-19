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
import { InvoiceDeleteButton } from "@/features/invoices/components/invoice-delete-button";
import { InvoiceSendButton } from "@/features/invoices/components/invoice-send-button";
import { InvoiceShareButton } from "@/features/invoices/components/invoice-share-button";
import { InvoiceStatusBadge } from "@/features/invoices/components/status-badge";
import { InvoiceStatusMenu } from "@/features/invoices/components/invoice-status-menu";
import { PaymentLinkCard } from "@/features/invoices/components/payment-link-card";
import { PeppolCard } from "@/features/peppol/components/peppol-card";
import { isStorecoveConfigured } from "@/features/peppol/storecove";
import { getInvoice } from "@/features/invoices/queries";
import { AttachmentsCard } from "@/features/attachments/components/attachments-card";
import { listAttachmentsFor } from "@/features/attachments/queries";
import { isStorageConfigured } from "@/lib/supabase/admin";
import { computeInvoice } from "@/features/invoices/totals";
import { EntityTags } from "@/features/tags/components/entity-tags";
import { COUNTRY_NAMES } from "@/lib/countries";
import { canCurrentUserSendEmail } from "@/features/mail-accounts/queries";
import { formatCents, formatDateString } from "@/lib/format";
import { isStripeConfigured } from "@/lib/stripe";
import { env } from "@/env";

function isOverdue(dueDate: string, status: string): boolean {
  if (status !== "sent") return false;
  if (!dueDate) return false;
  const due = new Date(dueDate + "T00:00:00");
  return due.getTime() < Date.now();
}

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const invoice = await getInvoice(id);
  if (!invoice) notFound();

  const [activities, attachments] = await Promise.all([
    listActivitiesFor("invoice", invoice.id),
    listAttachmentsFor("invoice", invoice.id),
  ]);

  const totals = computeInvoice(
    invoice.lines.map((l) => ({
      description: l.description,
      quantity: String(l.quantity),
      unitPrice: (Number(l.unitPriceCents) / 100).toFixed(2),
      vatRate: String(l.vatRate),
    })),
  );

  const overdue = isOverdue(invoice.dueDate, invoice.status);

  const customerAddress = invoice.company
    ? [
        invoice.company.addressLine1,
        invoice.company.addressLine2,
        [invoice.company.postalCode, invoice.company.city]
          .filter(Boolean)
          .join(" "),
        invoice.company.country
          ? COUNTRY_NAMES[invoice.company.country] ?? invoice.company.country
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
          render={<Link href="/invoices" />}
        >
          <ArrowLeft className="size-4" />
          All invoices
        </Button>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-3">
              <h1 className="font-mono text-3xl font-semibold tracking-tight">
                {invoice.number}
              </h1>
              <InvoiceStatusBadge
                status={overdue ? "overdue" : invoice.status}
              />
            </div>
            {invoice.title && (
              <p className="text-muted-foreground text-sm">{invoice.title}</p>
            )}
            {invoice.quote && (
              <p className="text-muted-foreground text-xs">
                Generated from quote{" "}
                <Link
                  href={`/quotes/${invoice.quote.id}`}
                  className="hover:underline"
                >
                  {invoice.quote.number}
                </Link>
              </p>
            )}
            <div className="pt-1">
              <EntityTags entity="invoice" entityId={invoice.id} />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              render={
                <a href={`/invoices/${invoice.id}/pdf`} target="_blank">
                  <Download className="size-4" />
                  Download PDF
                </a>
              }
            />
            <Button
              variant="outline"
              size="sm"
              render={<Link href={`/invoices/${invoice.id}/edit`} />}
            >
              <Pencil className="size-4" />
              Edit
            </Button>
            <InvoiceShareButton
              invoiceId={invoice.id}
              initialToken={invoice.publicToken}
              publicViewedAt={invoice.publicViewedAt}
              baseUrl={env.NEXT_PUBLIC_APP_URL}
            />
            <InvoiceSendButton
              invoiceId={invoice.id}
              invoiceNumber={invoice.number}
              defaultTo={invoice.contact?.email ?? ""}
              defaultSubject={
                invoice.title
                  ? `${invoice.title} — ${invoice.number}`
                  : `Invoice ${invoice.number}`
              }
              defaultBody={`Hi${
                invoice.contact?.firstName
                  ? ` ${invoice.contact.firstName}`
                  : ""
              },\n\nPlease find attached invoice ${invoice.number}.\n\nDue date: ${formatDateString(invoice.dueDate) ?? invoice.dueDate}.${
                invoice.stripePaymentLinkUrl
                  ? `\n\nPay online: ${invoice.stripePaymentLinkUrl}`
                  : ""
              }\n\nKind regards`}
              emailConfigured={await canCurrentUserSendEmail()}
            />
            <InvoiceStatusMenu id={invoice.id} current={invoice.status} />
            <InvoiceDeleteButton id={invoice.id} />
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Customer</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {invoice.company ? (
              <Link
                href={`/companies/${invoice.company.id}`}
                className="font-medium hover:underline"
              >
                {invoice.company.name}
              </Link>
            ) : (
              <p className="text-muted-foreground">No customer attached.</p>
            )}
            {invoice.company?.vatNumber && (
              <p className="text-muted-foreground font-mono text-xs">
                {invoice.company.vatNumber}
              </p>
            )}
            {customerAddress.length > 0 && (
              <address className="text-muted-foreground not-italic">
                {customerAddress.map((line, i) => (
                  <div key={i}>{line}</div>
                ))}
              </address>
            )}
            {invoice.contact && (
              <Link
                href={`/contacts/${invoice.contact.id}`}
                className="text-muted-foreground hover:text-foreground block hover:underline"
              >
                Attn:{" "}
                {[invoice.contact.firstName, invoice.contact.lastName]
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
              value={formatDateString(invoice.issueDate)}
            />
            <DetailRow
              label="Due"
              value={
                <span
                  className={
                    overdue
                      ? "text-rose-700 dark:text-rose-400 font-medium"
                      : ""
                  }
                >
                  {formatDateString(invoice.dueDate)}
                </span>
              }
            />
            {invoice.paymentTerms && (
              <DetailRow label="Terms" value={invoice.paymentTerms} />
            )}
            {invoice.sentAt && (
              <DetailRow
                label="Sent"
                value={formatDateString(
                  invoice.sentAt.toISOString().slice(0, 10),
                )}
              />
            )}
            {invoice.paidAt && (
              <DetailRow
                label="Paid"
                value={formatDateString(
                  invoice.paidAt.toISOString().slice(0, 10),
                )}
              />
            )}
            {invoice.deal && (
              <DetailRow
                label="Deal"
                value={
                  <Link
                    href={`/deals/${invoice.deal.id}`}
                    className="hover:underline"
                  >
                    {invoice.deal.title}
                  </Link>
                }
              />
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
            <p className="text-muted-foreground mt-1 text-xs">
              VAT {formatCents(invoice.vatCents, invoice.currency)} on{" "}
              {formatCents(invoice.subtotalCents, invoice.currency)}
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
                <th className="py-2 pr-3 font-medium text-right">Subtotal</th>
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
                    <td className="py-2 pr-3 text-right tabular-nums">
                      {t
                        ? formatCents(t.subtotalCents, invoice.currency)
                        : "—"}
                    </td>
                    <td className="py-2 pr-3 text-right tabular-nums font-medium">
                      {t ? formatCents(t.totalCents, invoice.currency) : "—"}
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
                  {formatCents(invoice.subtotalCents, invoice.currency)}
                </td>
              </tr>
              {totals.vatByRate.map((b) => (
                <tr key={b.rate}>
                  <td
                    colSpan={4}
                    className="text-muted-foreground py-1 pr-3 text-right text-xs"
                  >
                    VAT {b.rate}% on{" "}
                    {formatCents(b.baseCents, invoice.currency)}
                  </td>
                  <td />
                  <td className="py-1 pr-3 text-right tabular-nums">
                    {formatCents(b.vatCents, invoice.currency)}
                  </td>
                </tr>
              ))}
              <tr className="border-border/60 border-t font-semibold">
                <td colSpan={4} className="py-2 pr-3 text-right">
                  Total
                </td>
                <td />
                <td className="py-2 pr-3 text-right tabular-nums">
                  {formatCents(invoice.totalCents, invoice.currency)}
                </td>
              </tr>
            </tfoot>
          </table>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <PaymentLinkCard
          invoiceId={invoice.id}
          url={invoice.stripePaymentLinkUrl}
          status={invoice.status}
          stripeConfigured={isStripeConfigured()}
        />
        <PeppolCard
          invoiceId={invoice.id}
          status={invoice.peppolStatus}
          sentAt={invoice.peppolSentAt}
          messageId={invoice.peppolMessageId}
          error={invoice.peppolError}
          enabledForWorkspace={invoice.workspace?.peppolEnabled ?? false}
          storecoveConfigured={isStorecoveConfigured()}
          invoiceStatus={invoice.status}
        />
      </div>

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

      <AttachmentsCard
        entity="invoice"
        entityId={invoice.id}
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
