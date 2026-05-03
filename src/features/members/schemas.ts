import { z } from "zod";

export const MEMBER_ROLES = ["owner", "admin", "member", "viewer"] as const;
export const memberRoleEnum = z.enum(MEMBER_ROLES);
export type MemberRole = z.infer<typeof memberRoleEnum>;

// Owners can change roles + remove anyone except themselves (the trigger
// blocks removing the last owner). Admins can do everything except
// promote/demote owners. Members and viewers can only leave on their own.
export const ROLE_LABELS: Record<MemberRole, string> = {
  owner: "Owner",
  admin: "Admin",
  member: "Member",
  viewer: "Viewer",
};

export const ROLE_DESCRIPTIONS: Record<MemberRole, string> = {
  owner: "Full access including billing and ownership transfer",
  admin: "Full access to records + invite + remove members",
  member: "Read + write records, no member management",
  viewer: "Read-only across the workspace",
};

// Roles an admin (non-owner) can assign when inviting.
export const INVITABLE_ROLES = ["admin", "member", "viewer"] as const;
export const invitableRoleEnum = z.enum(INVITABLE_ROLES);

export const inviteMemberSchema = z.object({
  email: z.email("Invalid email"),
  role: invitableRoleEnum,
});

export const updateRoleSchema = z.object({
  userId: z.uuid(),
  role: memberRoleEnum,
});

export const removeMemberSchema = z.object({
  userId: z.uuid(),
});

export const inviteIdSchema = z.object({ id: z.uuid() });

export const acceptInviteSchema = z.object({
  token: z.string().min(16).max(128),
});

export type InviteMemberValues = z.output<typeof inviteMemberSchema>;
export type UpdateRoleValues = z.output<typeof updateRoleSchema>;
