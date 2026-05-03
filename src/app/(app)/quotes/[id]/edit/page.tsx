import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  listCompaniesForBilling,
  listCompaniesForSelect,
} from "@/features/companies/queries";
import { listContactsForSelect } from "@/features/contacts/queries";
import { listDealsForSelect } from "@/features/deals/queries";
import { listLineItemTemplates } from "@/features/line-item-templates/queries";
import { QuoteForm } from "@/features/quotes/components/quote-form";
import { getQuote } from "@/features/quotes/queries";
import { isAiConfigured } from "@/lib/ai/client";

export default async function EditQuotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [quote, companies, companiesFull, contacts, deals, templates] =
    await Promise.all([
      getQuote(id),
      listCompaniesForSelect(),
      listCompaniesForBilling(),
      listContactsForSelect(),
      listDealsForSelect(),
      listLineItemTemplates(),
    ]);

  if (!quote || !quote.workspace) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 mb-2"
          render={<Link href={`/quotes/${quote.id}`} />}
        >
          <ArrowLeft className="size-4" />
          Back to quote
        </Button>
        <h1 className="text-3xl font-semibold tracking-tight">
          Edit {quote.number}
        </h1>
      </div>

      <QuoteForm
        mode="edit"
        workspace={quote.workspace}
        companies={companies}
        companiesFull={companiesFull}
        contacts={contacts}
        deals={deals}
        templates={templates}
        aiConfigured={isAiConfigured()}
        quote={{
          ...quote,
          lines: quote.lines.map((l) => ({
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
