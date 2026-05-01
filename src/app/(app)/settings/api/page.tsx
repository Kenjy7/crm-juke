import { PageHeader } from "@/components/app/page-header";
import { ApiKeysManager } from "@/features/api-keys/components/api-keys-manager";
import { listApiKeys } from "@/features/api-keys/queries";

export default async function ApiSettingsPage() {
  const keys = await listApiKeys();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="API"
        description="Issue API keys for the public REST API. Keys are workspace-scoped and can be revoked at any time."
      />
      <ApiKeysManager keys={keys} />
    </div>
  );
}
