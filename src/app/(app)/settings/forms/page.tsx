import { PageHeader } from "@/components/app/page-header";
import { env } from "@/env";
import { FormsList } from "@/features/lead-forms/components/forms-list";
import { NewLeadFormTrigger } from "@/features/lead-forms/components/lead-form-dialog";
import { listLeadForms } from "@/features/lead-forms/queries";

export default async function FormsSettingsPage() {
  const forms = await listLeadForms();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Lead capture forms"
        description="Embed forms on your website to capture leads. Submissions become contacts (and optionally deals) in this workspace."
        actions={<NewLeadFormTrigger />}
      />
      <FormsList forms={forms} baseUrl={env.NEXT_PUBLIC_APP_URL} />
    </div>
  );
}
