import { and, eq, gt, isNull } from "drizzle-orm";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { AcceptInviteForm } from "@/features/members/components/accept-invite-form";
import { ROLE_LABELS, type MemberRole } from "@/features/members/schemas";
import { db } from "@/lib/db";
import { workspaceInvites, workspaces } from "@/lib/db/schema";
import { createClient } from "@/lib/supabase/server";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  // Look up the invite directly via the service-role client — the page
  // is public so we can't rely on RLS, and the token IS the auth.
  const [invite] = await db
    .select({
      id: workspaceInvites.id,
      email: workspaceInvites.email,
      role: workspaceInvites.role,
      expiresAt: workspaceInvites.expiresAt,
      workspaceName: workspaces.name,
    })
    .from(workspaceInvites)
    .innerJoin(workspaces, eq(workspaces.id, workspaceInvites.workspaceId))
    .where(
      and(
        eq(workspaceInvites.token, token),
        isNull(workspaceInvites.acceptedAt),
        gt(workspaceInvites.expiresAt, new Date()),
      ),
    )
    .limit(1);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <div className="bg-background flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="font-display text-2xl">
            {invite ? "You've been invited" : "Invitation unavailable"}
          </CardTitle>
          <CardDescription>
            {invite
              ? `Join ${invite.workspaceName} on Juke CRM`
              : "This invitation is invalid, expired, or already accepted."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {invite ? (
            <>
              <div className="bg-muted/50 ring-foreground/10 space-y-1.5 rounded-lg px-4 py-3 text-sm ring-1">
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Workspace</span>
                  <span className="font-medium">{invite.workspaceName}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">Role</span>
                  <span className="font-medium">
                    {ROLE_LABELS[invite.role as MemberRole]}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-muted-foreground">For</span>
                  <span className="font-mono text-xs">{invite.email}</span>
                </div>
              </div>

              {user ? (
                <AcceptInviteForm
                  token={token}
                  signedInAs={user.email ?? "your account"}
                />
              ) : (
                <div className="space-y-3 text-center text-sm">
                  <p className="text-muted-foreground">
                    Sign in (or create an account) with{" "}
                    <span className="text-foreground font-mono">
                      {invite.email}
                    </span>{" "}
                    to accept the invitation.
                  </p>
                  <div className="flex flex-col gap-2">
                    <Button
                      render={
                        <Link
                          href={`/signup?email=${encodeURIComponent(
                            invite.email,
                          )}&next=/invite/${token}`}
                        />
                      }
                    >
                      Create account
                    </Button>
                    <Button
                      variant="outline"
                      render={
                        <Link
                          href={`/login?email=${encodeURIComponent(
                            invite.email,
                          )}&next=/invite/${token}`}
                        />
                      }
                    >
                      I already have an account
                    </Button>
                  </div>
                </div>
              )}
            </>
          ) : (
            <Button variant="outline" className="w-full" render={<Link href="/" />}>
              Back to homepage
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
