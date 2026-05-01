import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { listContactsForSelect } from "@/features/contacts/queries";
import { listDealsForSelect } from "@/features/deals/queries";
import { RecurringForm } from "@/features/recurring/components/recurring-form";
import { getWorkspace } from "@/features/settings/queries";

export default async function NewRecurringPage({
  searchParams,
}: {
  searchParams: Promise<{ company?: string; deal?: string }>;
}) {
  const sp = await searchParams;

  const [workspace, companies, contacts, deals] = await Promise.all([
    getWorkspace(),
    listCompaniesForSelect(),
    listContactsForSelect(),
    listDealsForSelect(),
  ]);
  if (!workspace) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 mb-2"
          render={<Link href="/recurring" />}
        >
          <ArrowLeft className="size-4" />
          All recurring
        </Button>
        <h1 className="text-3xl font-semibold tracking-tight">
          New recurring invoice
        </h1>
      </div>

      <RecurringForm
        mode="create"
        workspace={workspace}
        companies={companies}
        contacts={contacts}
        deals={deals}
        defaultCompanyId={sp.company ?? null}
        defaultDealId={sp.deal ?? null}
      />
    </div>
  );
}
