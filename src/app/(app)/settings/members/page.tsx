import { MembersManager } from "@/features/members/components/members-manager";
import {
  listPendingInvites,
  listWorkspaceMembers,
} from "@/features/members/queries";
import type { MemberRole } from "@/features/members/schemas";
import { requireWorkspace } from "@/lib/auth";
import { isEmailConfigured } from "@/lib/email";

export default async function MembersSettingsPage() {
  const [members, pendingInvites, ws] = await Promise.all([
    listWorkspaceMembers(),
    listPendingInvites(),
    requireWorkspace(),
  ]);
  return (
    <MembersManager
      members={members}
      pendingInvites={pendingInvites}
      currentUserId={ws.userId}
      currentUserRole={ws.role as MemberRole}
      emailConfigured={isEmailConfigured()}
    />
  );
}
