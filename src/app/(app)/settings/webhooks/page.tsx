import { PageHeader } from "@/components/app/page-header";
import { NewWebhookTrigger } from "@/features/webhooks/components/webhook-form-dialog";
import { WebhooksTable } from "@/features/webhooks/components/webhooks-table";
import { listWebhooks } from "@/features/webhooks/queries";

export default async function WebhooksSettingsPage() {
  const endpoints = await listWebhooks();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Webhooks"
        description="Subscribe a URL to events from this workspace. Each delivery is a signed POST with a JSON payload — verify with the endpoint's secret."
        actions={<NewWebhookTrigger />}
      />
      <WebhooksTable endpoints={endpoints} />
    </div>
  );
}
