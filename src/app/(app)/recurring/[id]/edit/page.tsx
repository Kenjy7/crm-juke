import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { listCompaniesForSelect } from "@/features/companies/queries";
import { listContactsForSelect } from "@/features/contacts/queries";
import { listDealsForSelect } from "@/features/deals/queries";
import { RecurringForm } from "@/features/recurring/components/recurring-form";
import { getRecurring } from "@/features/recurring/queries";
import { getWorkspace } from "@/features/settings/queries";

export default async function EditRecurringPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const [workspace, template, companies, contacts, deals] = await Promise.all([
    getWorkspace(),
    getRecurring(id),
    listCompaniesForSelect(),
    listContactsForSelect(),
    listDealsForSelect(),
  ]);

  if (!workspace || !template) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 mb-2"
          render={<Link href={`/recurring/${id}`} />}
        >
          <ArrowLeft className="size-4" />
          Back
        </Button>
        <h1 className="text-3xl font-semibold tracking-tight">
          Edit recurring invoice
        </h1>
      </div>

      <RecurringForm
        mode="edit"
        workspace={workspace}
        companies={companies}
        contacts={contacts}
        deals={deals}
        template={template}
      />
    </div>
  );
}
