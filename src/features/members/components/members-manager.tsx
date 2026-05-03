"use client";

import {
  ChevronDown,
  Clock,
  Copy,
  LogOut,
  Mail,
  Plus,
  Trash2,
  UserCog,
} from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  inviteMemberAction,
  removeMemberAction,
  revokeInviteAction,
  updateMemberRoleAction,
} from "@/features/members/actions";
import type {
  PendingInvite,
  WorkspaceMemberRow,
} from "@/features/members/queries";
import {
  INVITABLE_ROLES,
  MEMBER_ROLES,
  ROLE_DESCRIPTIONS,
  ROLE_LABELS,
  type MemberRole,
} from "@/features/members/schemas";

export function MembersManager({
  members,
  pendingInvites,
  currentUserId,
  currentUserRole,
  emailConfigured,
}: {
  members: WorkspaceMemberRow[];
  pendingInvites: PendingInvite[];
  currentUserId: string;
  currentUserRole: MemberRole;
  emailConfigured: boolean;
}) {
  const canManage =
    currentUserRole === "owner" || currentUserRole === "admin";
  const isOwner = currentUserRole === "owner";

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div>
            <CardTitle className="text-base">Members</CardTitle>
            <CardDescription>
              {members.length}{" "}
              {members.length === 1 ? "person has" : "people have"} access to
              this workspace.
            </CardDescription>
          </div>
          {canManage && <InviteButton emailConfigured={emailConfigured} />}
        </CardHeader>
        <CardContent>
          <ul className="divide-border/60 divide-y">
            {members.map((m) => (
              <MemberRow
                key={m.userId}
                member={m}
                isSelf={m.userId === currentUserId}
                canChangeRoles={isOwner}
                canRemove={canManage || m.userId === currentUserId}
              />
            ))}
          </ul>
        </CardContent>
      </Card>

      {canManage && pendingInvites.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Pending invites</CardTitle>
            <CardDescription>
              Sent but not yet accepted. Each link expires automatically.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-border/60 divide-y">
              {pendingInvites.map((invite) => (
                <InviteRow key={invite.id} invite={invite} />
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-sm">Roles</CardTitle>
        </CardHeader>
        <CardContent className="text-muted-foreground space-y-1.5 text-sm">
          {MEMBER_ROLES.map((r) => (
            <div key={r} className="grid grid-cols-[5rem_1fr] gap-2">
              <span className="text-foreground font-medium">
                {ROLE_LABELS[r]}
              </span>
              <span>{ROLE_DESCRIPTIONS[r]}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function InviteButton({ emailConfigured }: { emailConfigured: boolean }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<(typeof INVITABLE_ROLES)[number]>("member");
  const [lastUrl, setLastUrl] = useState<string | null>(null);

  const create = useAction(inviteMemberAction, {
    onSuccess({ data }) {
      if (!data) return;
      if (data.emailed) {
        toast.success(`Invite sent to ${email}`);
        setOpen(false);
        setEmail("");
      } else {
        // Email isn't configured — surface the URL inline so the inviter
        // can copy/paste it.
        setLastUrl(data.acceptUrl);
        toast.success("Invite created — copy the link below");
      }
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setLastUrl(null);
      }}
    >
      <DialogTrigger
        render={
          <Button>
            <Plus className="size-4" />
            Invite member
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite a teammate</DialogTitle>
          <DialogDescription>
            They&apos;ll get an email with a link that&apos;s valid for 7 days.
          </DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="invite-email">Email address</FieldLabel>
            <Input
              id="invite-email"
              type="email"
              autoFocus
              placeholder="teammate@company.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="invite-role">Role</FieldLabel>
            <Select
              value={role}
              onValueChange={(v) =>
                setRole(v as (typeof INVITABLE_ROLES)[number])
              }
            >
              <SelectTrigger id="invite-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {INVITABLE_ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]} — {ROLE_DESCRIPTIONS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          {!emailConfigured && (
            <FieldDescription>
              Email isn&apos;t configured (no <code>RESEND_API_KEY</code>).
              You&apos;ll get a copyable link instead of a sent email.
            </FieldDescription>
          )}
          {lastUrl && (
            <Field>
              <FieldLabel>Accept link</FieldLabel>
              <div className="flex items-center gap-2">
                <Input value={lastUrl} readOnly className="font-mono text-xs" />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    navigator.clipboard.writeText(lastUrl);
                    toast.success("Copied");
                  }}
                >
                  <Copy className="size-4" />
                </Button>
              </div>
            </Field>
          )}
        </FieldGroup>
        <DialogFooter>
          <Button
            variant="ghost"
            onClick={() => setOpen(false)}
            disabled={create.isExecuting}
          >
            Close
          </Button>
          <Button
            onClick={() => create.execute({ email, role })}
            disabled={create.isExecuting || !email.trim()}
          >
            {create.isExecuting ? "Sending…" : "Send invite"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MemberRow({
  member,
  isSelf,
  canChangeRoles,
  canRemove,
}: {
  member: WorkspaceMemberRow;
  isSelf: boolean;
  canChangeRoles: boolean;
  canRemove: boolean;
}) {
  const router = useRouter();

  const updateRole = useAction(updateMemberRoleAction, {
    onSuccess() {
      toast.success("Role updated");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const remove = useAction(removeMemberAction, {
    onSuccess({ data }) {
      if (data?.leftWorkspace) {
        toast.success("You've left the workspace");
        router.push("/dashboard");
        router.refresh();
      } else {
        toast.success("Member removed");
      }
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <li className="flex items-center gap-3 py-3 text-sm">
      <span className="bg-primary/10 text-primary flex size-8 items-center justify-center rounded-full text-xs font-semibold">
        {member.email.slice(0, 1).toUpperCase()}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium">
          {member.email}
          {isSelf && (
            <span className="text-muted-foreground ml-2 text-xs">(you)</span>
          )}
        </p>
        <p className="text-muted-foreground text-xs">
          Joined {member.joinedAt.toLocaleDateString("en-GB")}
        </p>
      </div>

      {canChangeRoles && !isSelf ? (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button variant="outline" size="sm">
                <UserCog className="size-3.5" />
                {ROLE_LABELS[member.role]}
                <ChevronDown className="size-3.5" />
              </Button>
            }
          />
          <DropdownMenuContent align="end">
            {MEMBER_ROLES.map((r) => (
              <DropdownMenuItem
                key={r}
                disabled={r === member.role || updateRole.isExecuting}
                onSelect={() =>
                  updateRole.execute({ userId: member.userId, role: r })
                }
              >
                {ROLE_LABELS[r]}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Badge variant="secondary" className="font-normal">
          {ROLE_LABELS[member.role]}
        </Badge>
      )}

      {canRemove && (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground hover:text-destructive"
          disabled={remove.isExecuting}
          onClick={() => {
            const confirmed = confirm(
              isSelf
                ? "Leave this workspace?"
                : `Remove ${member.email} from the workspace?`,
            );
            if (confirmed) remove.execute({ userId: member.userId });
          }}
          aria-label={isSelf ? "Leave workspace" : "Remove member"}
        >
          {isSelf ? (
            <LogOut className="size-4" />
          ) : (
            <Trash2 className="size-4" />
          )}
        </Button>
      )}
    </li>
  );
}

function InviteRow({ invite }: { invite: PendingInvite }) {
  const remove = useAction(revokeInviteAction, {
    onSuccess() {
      toast.success("Invite revoked");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  return (
    <li className="flex items-center gap-3 py-3 text-sm">
      <Mail className="text-muted-foreground size-4" />
      <div className="min-w-0 flex-1">
        <p className="font-medium">{invite.email}</p>
        <p className="text-muted-foreground inline-flex items-center gap-1 text-xs">
          <Clock className="size-3" />
          Expires {invite.expiresAt.toLocaleDateString("en-GB")}
        </p>
      </div>
      <Badge variant="secondary" className="font-normal">
        {ROLE_LABELS[invite.role]}
      </Badge>
      <Button
        variant="ghost"
        size="sm"
        className="text-muted-foreground hover:text-destructive"
        disabled={remove.isExecuting}
        onClick={() => {
          if (confirm(`Revoke invite for ${invite.email}?`)) {
            remove.execute({ id: invite.id });
          }
        }}
        aria-label="Revoke invite"
      >
        <Trash2 className="size-4" />
      </Button>
    </li>
  );
}
