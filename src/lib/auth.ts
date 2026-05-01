import "server-only";
import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cache } from "react";
import { withRLS } from "@/lib/db";
import { workspaceMembers, workspaces } from "@/lib/db/schema";
import { createClient } from "@/lib/supabase/server";

// React `cache` memoises across the whole render of a single request.
// Without this, every query helper that calls requireUser() triggers a
// fresh Supabase auth roundtrip — a dashboard with 4 query families paid
// 4× the auth cost per page load.

export const requireUser = cache(async () => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");
  return user;
});

export const requireWorkspace = cache(async () => {
  const user = await requireUser();
  const [membership] = await withRLS(user.id, (tx) =>
    tx
      .select({
        workspaceId: workspaceMembers.workspaceId,
        role: workspaceMembers.role,
        workspaceName: workspaces.name,
      })
      .from(workspaceMembers)
      .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
      .where(eq(workspaceMembers.userId, user.id))
      .limit(1),
  );

  if (!membership) {
    throw new Error(
      "User has no workspace — signup trigger may have failed.",
    );
  }

  return {
    user,
    userId: user.id,
    workspaceId: membership.workspaceId,
    workspaceName: membership.workspaceName,
    role: membership.role,
  };
});
