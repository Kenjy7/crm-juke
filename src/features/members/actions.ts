"use server";

import crypto from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import {
  apiKeys,
  externalCalendars,
  mailAccounts,
  workspaceInvites,
  workspaceMembers,
  workspaces,
} from "@/lib/db/schema";
import {
  ActionError,
  authActionClient,
  workspaceActionClient,
} from "@/lib/safe-action";
import { setActiveWorkspaceCookie } from "@/lib/active-workspace";
import { sendInviteEmail } from "./invite-email";
import {
  acceptInviteSchema,
  inviteIdSchema,
  inviteMemberSchema,
  removeMemberSchema,
  updateRoleSchema,
} from "./schemas";
import { assertNotDemo } from "@/lib/demo-guard";

const INVITE_TTL_DAYS = 7;

function newInviteToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

function ensureCanManage(role: string) {
  if (role !== "owner" && role !== "admin") {
    throw new ActionError("Only owners and admins can manage members");
  }
}

export const inviteMemberAction = workspaceActionClient
  .inputSchema(inviteMemberSchema)
  .action(async ({ parsedInput, ctx }): Promise<{
    inviteId: string;
    acceptUrl: string;
    emailed: boolean;
  }> => {
    ensureCanManage(ctx.role);

    const email = parsedInput.email.trim().toLowerCase();

    // De-dup: if there's already a non-expired pending invite for this
    // email, reuse it (refresh the expiry) instead of stacking.
    const [existing] = await ctx.db
      .select()
      .from(workspaceInvites)
      .where(
        and(
          eq(workspaceInvites.workspaceId, ctx.workspaceId),
          eq(workspaceInvites.email, email),
          sql`${workspaceInvites.acceptedAt} is null`,
        ),
      )
      .limit(1);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + INVITE_TTL_DAYS);

    let invite = existing;
    if (invite) {
      const [updated] = await ctx.db
        .update(workspaceInvites)
        .set({ role: parsedInput.role, expiresAt })
        .where(eq(workspaceInvites.id, invite.id))
        .returning();
      invite = updated ?? invite;
    } else {
      const [inserted] = await ctx.db
        .insert(workspaceInvites)
        .values({
          workspaceId: ctx.workspaceId,
          email,
          role: parsedInput.role,
          token: newInviteToken(),
          invitedByUserId: ctx.userId,
          expiresAt,
        })
        .returning();
      if (!inserted) throw new ActionError("Failed to create invite");
      invite = inserted;
    }

    // Look up the workspace name for the email body — best-effort.
    const [ws] = await ctx.db
      .select({ name: workspaces.name })
      .from(workspaces)
      .where(eq(workspaces.id, ctx.workspaceId))
      .limit(1);

    // Pull the inviter's email for the message body.
    const { data: inviter } = await ctx.supabase.auth.getUser();
    const inviterEmail = inviter.user?.email ?? "A teammate";

    let result;
    try {
      result = await sendInviteEmail({
        to: email,
        workspaceName: ws?.name ?? "your workspace",
        inviterName: inviterEmail,
        role: parsedInput.role,
        token: invite.token,
        expiresAt: invite.expiresAt,
      });
    } catch (e) {
      // Email send failure shouldn't block the invite — surface a copyable
      // link instead.
      result = {
        sent: false,
        acceptUrl: `/invite/${invite.token}`,
      };
      console.error("[invite email]", e);
    }

    revalidatePath("/settings/members");
    return {
      inviteId: invite.id,
      acceptUrl: result.acceptUrl,
      emailed: result.sent,
    };
  });

export const revokeInviteAction = workspaceActionClient
  .inputSchema(inviteIdSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertNotDemo();
    ensureCanManage(ctx.role);

    const [row] = await ctx.db
      .delete(workspaceInvites)
      .where(
        and(
          eq(workspaceInvites.id, parsedInput.id),
          eq(workspaceInvites.workspaceId, ctx.workspaceId),
        ),
      )
      .returning({ id: workspaceInvites.id });

    if (!row) throw new ActionError("Invite not found");

    revalidatePath("/settings/members");
    return { id: row.id };
  });

export const removeMemberAction = workspaceActionClient
  .inputSchema(removeMemberSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertNotDemo();
    // Members can remove themselves; admins can remove others. The DB
    // trigger enforces "can't remove the last owner".
    const isSelf = parsedInput.userId === ctx.userId;
    if (!isSelf) {
      ensureCanManage(ctx.role);
      // Admins manage members and viewers; only owners can remove owners
      // and admins.
      const [target] = await ctx.db
        .select({ role: workspaceMembers.role })
        .from(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, ctx.workspaceId),
            eq(workspaceMembers.userId, parsedInput.userId),
          ),
        )
        .limit(1);
      if (!target) throw new ActionError("Member not found");
      if (
        ctx.role !== "owner" &&
        (target.role === "owner" || target.role === "admin")
      ) {
        throw new ActionError("Only owners can remove owners and admins");
      }
    }

    try {
      await ctx.db
        .delete(workspaceMembers)
        .where(
          and(
            eq(workspaceMembers.workspaceId, ctx.workspaceId),
            eq(workspaceMembers.userId, parsedInput.userId),
          ),
        );
    } catch (e) {
      // The trigger raises on last-owner removal — surface a clean message.
      const msg = e instanceof Error ? e.message : "";
      if (msg.includes("last owner")) {
        throw new ActionError(
          "Promote another member to owner before leaving the workspace",
        );
      }
      throw e;
    }

    // Cut off everything that kept acting on the member's behalf. These
    // rows are private to the member under RLS, so use the service role,
    // strictly scoped to this workspace + user.
    await db
      .delete(mailAccounts)
      .where(
        and(
          eq(mailAccounts.workspaceId, ctx.workspaceId),
          eq(mailAccounts.userId, parsedInput.userId),
        ),
      );
    await db
      .delete(externalCalendars)
      .where(
        and(
          eq(externalCalendars.workspaceId, ctx.workspaceId),
          eq(externalCalendars.userId, parsedInput.userId),
        ),
      );
    await db
      .update(apiKeys)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(apiKeys.workspaceId, ctx.workspaceId),
          eq(apiKeys.createdById, parsedInput.userId),
          sql`${apiKeys.revokedAt} is null`,
        ),
      );

    revalidatePath("/settings/members");
    return { ok: true, leftWorkspace: isSelf };
  });

export const updateMemberRoleAction = workspaceActionClient
  .inputSchema(updateRoleSchema)
  .action(async ({ parsedInput, ctx }) => {
    assertNotDemo();
    if (ctx.role !== "owner") {
      throw new ActionError("Only owners can change member roles");
    }

    try {
      await ctx.db
        .update(workspaceMembers)
        .set({ role: parsedInput.role })
        .where(
          and(
            eq(workspaceMembers.workspaceId, ctx.workspaceId),
            eq(workspaceMembers.userId, parsedInput.userId),
          ),
        );
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      if (msg.includes("last owner")) {
        throw new ActionError("Cannot demote the last owner");
      }
      throw e;
    }

    revalidatePath("/settings/members");
    return { ok: true };
  });

/**
 * Accept-invite is `authActionClient` — runs after Supabase signup/login,
 * but doesn't need a workspace context (the user might not be in any).
 * The SQL function does the workspace_members insert + invite update under
 * a single SECURITY DEFINER pass.
 */
export const acceptInviteAction = authActionClient
  .inputSchema(acceptInviteSchema)
  .action(async ({ parsedInput, ctx }): Promise<{ workspaceId: string }> => {
    const { withRLS } = await import("@/lib/db");

    // Unscoped: the user isn't in the target workspace yet.
    let result;
    try {
      result = await withRLS(
        ctx.userId,
        (tx) =>
          tx.execute<{ accept_workspace_invite: string }>(
            sql`SELECT public.accept_workspace_invite(${parsedInput.token}) as accept_workspace_invite`,
          ),
        null,
      );
    } catch (e) {
      const msg = e instanceof Error ? `${e.message} ${String(e.cause ?? "")}` : "";
      if (msg.includes("different email")) {
        throw new ActionError(
          "This invite was sent to a different email address. Sign in with that address to accept it.",
        );
      }
      throw new ActionError("Invite is invalid, expired, or already accepted");
    }

    const workspaceId = result[0]?.accept_workspace_invite;
    if (!workspaceId) {
      throw new ActionError("Invite is invalid, expired, or already accepted");
    }

    // Land in the workspace they just joined.
    await setActiveWorkspaceCookie(workspaceId);

    revalidatePath("/", "layout");
    return { workspaceId };
  });
