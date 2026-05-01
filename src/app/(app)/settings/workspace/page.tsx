import { MembersList } from "@/features/members/components/members-list";
import { listWorkspaceMembers } from "@/features/members/queries";
import { WorkspaceForm } from "@/features/settings/components/workspace-form";
import { requireWorkspace } from "@/lib/auth";

export default async function WorkspaceSettingsPage() {
  const { workspaceName, userId } = await requireWorkspace();
  const members = await listWorkspaceMembers();
  return (
    <div className="flex flex-col gap-6">
      <WorkspaceForm defaultName={workspaceName} />
      <MembersList members={members} currentUserId={userId} />
    </div>
  );
}
