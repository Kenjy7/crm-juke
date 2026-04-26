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
import { QuoteForm } from "@/features/quotes/components/quote-form";
import { getNextQuoteNumber } from "@/features/quotes/queries";
import { getWorkspace } from "@/features/settings/queries";
import { isAiConfigured } from "@/lib/ai/client";

export default async function NewQuotePage({
  searchParams,
}: {
  searchParams: Promise<{ company?: string; deal?: string }>;
}) {
  const sp = await searchParams;

  const [workspace, companies, companiesFull, contacts, deals, defaultNumber] =
    await Promise.all([
      getWorkspace(),
      listCompaniesForSelect(),
      listCompaniesForBilling(),
      listContactsForSelect(),
      listDealsForSelect(),
      getNextQuoteNumber(),
    ]);

  if (!workspace) notFound();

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
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="text-3xl font-semibold tracking-tight">New quote</h1>
          <span className="text-muted-foreground font-mono text-sm">
            Number: {defaultNumber}
          </span>
        </div>
      </div>

      <QuoteForm
        mode="create"
        workspace={workspace}
        companies={companies}
        companiesFull={companiesFull}
        contacts={contacts}
        deals={deals}
        defaultNumber={defaultNumber}
        defaultCompanyId={sp.company ?? null}
        defaultDealId={sp.deal ?? null}
        aiConfigured={isAiConfigured()}
      />
    </div>
  );
}
