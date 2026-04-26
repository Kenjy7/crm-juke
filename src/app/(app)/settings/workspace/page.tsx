import { WorkspaceForm } from "@/features/settings/components/workspace-form";
import { requireWorkspace } from "@/lib/auth";

export default async function WorkspaceSettingsPage() {
  const { workspaceName } = await requireWorkspace();
  return <WorkspaceForm defaultName={workspaceName} />;
}
