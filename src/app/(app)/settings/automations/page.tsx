import { Plus } from "lucide-react";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { AutomationFormDialog } from "@/features/automations/components/automation-form-dialog";
import { AutomationsTable } from "@/features/automations/components/automations-table";
import { listAutomations } from "@/features/automations/queries";

export default async function AutomationsSettingsPage() {
  const automations = await listAutomations();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Automations"
        description="Run actions automatically when events happen — for example, create onboarding tasks when a deal is won, or notify the team when an invoice is paid."
        actions={
          <AutomationFormDialog mode="create">
            <Button>
              <Plus className="size-4" />
              New automation
            </Button>
          </AutomationFormDialog>
        }
      />
      <AutomationsTable automations={automations} />
    </div>
  );
}
