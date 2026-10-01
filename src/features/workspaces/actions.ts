"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import {
  listMemberships,
  setActiveWorkspaceCookie,
} from "@/lib/active-workspace";
import { ActionError, authActionClient } from "@/lib/safe-action";

export const switchWorkspaceAction = authActionClient
  .inputSchema(z.object({ workspaceId: z.uuid() }))
  .action(async ({ parsedInput, ctx }) => {
    const memberships = await listMemberships(ctx.userId);
    if (!memberships.some((m) => m.workspaceId === parsedInput.workspaceId)) {
      throw new ActionError("You are not a member of that workspace");
    }
    await setActiveWorkspaceCookie(parsedInput.workspaceId);
    // Every page is workspace-scoped; start fresh from the dashboard.
    redirect("/dashboard");
  });
