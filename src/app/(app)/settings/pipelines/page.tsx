import { PageHeader } from "@/components/app/page-header";
import { PipelinesManager } from "@/features/pipelines/components/pipelines-manager";
import { listPipelines } from "@/features/pipelines/queries";

export default async function PipelinesSettingsPage() {
  const pipelines = await listPipelines();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Pipelines"
        description="Customise the stages your deals move through. Each workspace ships with a default pipeline you can edit, and you can add more for different sales motions."
      />
      <PipelinesManager pipelines={pipelines} />
    </div>
  );
}
