import "server-only";
import { and, asc, eq, gt, isNull, sql } from "drizzle-orm";
import { requireUser, requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { workspaceInvites } from "@/lib/db/schema";
import type { MemberRole } from "./schemas";

export type WorkspaceMemberRow = {
  userId: string;
  email: string;
  role: MemberRole;
  joinedAt: Date;
};

export async function listWorkspaceMembers(): Promise<WorkspaceMemberRow[]> {
  const user = await requireUser();
  const { workspaceId } = await requireWorkspace();

  return withRLS(user.id, async (tx) => {
    // tx.execute() with raw SQL doesn't run Drizzle's column parsers, so
    // timestamp columns come back as ISO strings. Coerce to Date here so
    // every consumer gets the same shape as the rest of the app.
    const result = await tx.execute<{
      user_id: string;
      email: string;
      role: MemberRole;
      joined_at: string | Date;
    }>(sql`SELECT * FROM public.list_workspace_members(${workspaceId}::uuid)`);

    return result.map((r) => ({
      userId: r.user_id,
      email: r.email,
      role: r.role,
      joinedAt: r.joined_at instanceof Date ? r.joined_at : new Date(r.joined_at),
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

export type PendingInvite = {
  id: string;
  email: string;
  role: MemberRole;
  expiresAt: Date;
  createdAt: Date;
};

export async function listPendingInvites(): Promise<PendingInvite[]> {
  const user = await requireUser();
  const { workspaceId } = await requireWorkspace();

  const now = new Date();
  return withRLS(user.id, async (tx) => {
    const rows = await tx
      .select({
        id: workspaceInvites.id,
        email: workspaceInvites.email,
        role: workspaceInvites.role,
        expiresAt: workspaceInvites.expiresAt,
        createdAt: workspaceInvites.createdAt,
      })
      .from(workspaceInvites)
      .where(
        and(
          eq(workspaceInvites.workspaceId, workspaceId),
          isNull(workspaceInvites.acceptedAt),
          gt(workspaceInvites.expiresAt, now),
        ),
      )
      .orderBy(asc(workspaceInvites.createdAt));
    return rows;
  });
}
