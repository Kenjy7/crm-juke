import "server-only";
import { sql } from "drizzle-orm";
import { requireUser, requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";

export type WorkspaceMemberRow = {
  userId: string;
  email: string;
  role: "owner" | "admin" | "member" | "viewer";
  joinedAt: Date;
};

export async function listWorkspaceMembers(): Promise<WorkspaceMemberRow[]> {
  const user = await requireUser();
  const { workspaceId } = await requireWorkspace();

  return withRLS(user.id, async (tx) => {
    const result = await tx.execute<{
      user_id: string;
      email: string;
      role: "owner" | "admin" | "member" | "viewer";
      joined_at: Date;
    }>(sql`SELECT * FROM public.list_workspace_members(${workspaceId}::uuid)`);

    return result.map((r) => ({
      userId: r.user_id,
      email: r.email,
      role: r.role,
      joinedAt: r.joined_at,
    }));
  });
}

export type MemberSelectOption = {
  id: string;
  label: string;
};

export async function listMembersForSelect(): Promise<MemberSelectOption[]> {
  const rows = await listWorkspaceMembers();
  return rows.map((r) => ({ id: r.userId, label: r.email }));
}
