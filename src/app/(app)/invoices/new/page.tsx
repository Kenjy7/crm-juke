import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { listContactsForSelect } from "@/features/contacts/queries";
import { listDealsForSelect } from "@/features/deals/queries";
import { InvoiceForm } from "@/features/invoices/components/invoice-form";
import { getNextInvoiceNumber } from "@/features/invoices/queries";
import { listLineItemTemplates } from "@/features/line-item-templates/queries";
import { getWorkspace } from "@/features/settings/queries";

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ company?: string; deal?: string; quote?: string }>;
}) {
  const sp = await searchParams;

  const [workspace, companies, contacts, deals, defaultNumber, templates] =
    await Promise.all([
      getWorkspace(),
      listCompaniesForSelect(),
      listContactsForSelect(),
      listDealsForSelect(),
      getNextInvoiceNumber(),
      listLineItemTemplates(),
    ]);

  if (!workspace) notFound();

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
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="text-3xl font-semibold tracking-tight">New invoice</h1>
          <span className="text-muted-foreground font-mono text-sm">
            Number: {defaultNumber}
          </span>
        </div>
      </div>

      <InvoiceForm
        mode="create"
        workspace={workspace}
        companies={companies}
        contacts={contacts}
        deals={deals}
        templates={templates}
        defaultNumber={defaultNumber}
        defaultCompanyId={sp.company ?? null}
        defaultDealId={sp.deal ?? null}
        defaultQuoteId={sp.quote ?? null}
      />
    </div>
  );
}
