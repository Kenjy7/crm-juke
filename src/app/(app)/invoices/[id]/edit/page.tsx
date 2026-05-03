import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { listContactsForSelect } from "@/features/contacts/queries";
import { listDealsForSelect } from "@/features/deals/queries";
import { InvoiceForm } from "@/features/invoices/components/invoice-form";
import { getInvoice } from "@/features/invoices/queries";
import { listLineItemTemplates } from "@/features/line-item-templates/queries";

export default async function EditInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [invoice, companies, contacts, deals, templates] = await Promise.all([
    getInvoice(id),
    listCompaniesForSelect(),
    listContactsForSelect(),
    listDealsForSelect(),
    listLineItemTemplates(),
  ]);

  if (!invoice || !invoice.workspace) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 mb-2"
          render={<Link href={`/invoices/${invoice.id}`} />}
        >
          <ArrowLeft className="size-4" />
          Back to invoice
        </Button>
        <h1 className="text-3xl font-semibold tracking-tight">
          Edit {invoice.number}
        </h1>
      </div>

      <InvoiceForm
        mode="edit"
        workspace={invoice.workspace}
        companies={companies}
        contacts={contacts}
        deals={deals}
        templates={templates}
        invoice={{
          ...invoice,
          lines: invoice.lines.map((l) => ({
            description: l.description,
            quantity: String(l.quantity),
            unitPriceCents: l.unitPriceCents,
            vatRate: String(l.vatRate),
          })),
        }}
      />
    </div>
  );
}
