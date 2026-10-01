import "server-only";
import * as Sentry from "@sentry/nextjs";
import { createSafeActionClient } from "next-safe-action";
import { db, withRLS } from "@/lib/db";
import { resolveActiveWorkspace } from "@/lib/active-workspace";
import { createClient } from "@/lib/supabase/server";

export class ActionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ActionError";
  }
}

export const actionClient = createSafeActionClient({
  defaultValidationErrorsShape: "flattened",
  handleServerError(e) {
    // Expected validation/auth failures — surface their message to the
    // client as-is and skip Sentry (would just bloat the error inbox).
    if (e instanceof ActionError) return e.message;

    // Anything else is unexpected: log it locally in dev for visibility
    // and report it to Sentry in any env where the SDK is configured.
    // The original error keeps its stack so Sentry's grouping works.
    if (process.env.NODE_ENV !== "production") {
      console.error("[action error]", e);
    }
    Sentry.captureException(e);

    return "Something went wrong. Please try again.";
  },
});

export const authActionClient = actionClient.use(async ({ next }) => {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new ActionError("Unauthorized");
  return next({ ctx: { userId: user.id, supabase } });
});

export const workspaceActionClient = authActionClient.use(
  async ({ next, ctx }) => {
    const membership = await resolveActiveWorkspace(ctx.userId);
    if (!membership) throw new ActionError("No workspace found");

    // Viewers are read-only — block every action wrapped in this client.
    // This is intentionally blanket: anything that goes through
    // workspaceActionClient is a mutation by convention.
    if (membership.role === "viewer") {
      throw new ActionError(
        "Your role is read-only. Ask an admin to upgrade you to make changes.",
      );
    }

    return withRLS(
      ctx.userId,
      (tx) =>
        next({
          ctx: {
            ...ctx,
            workspaceId: membership.workspaceId,
            role: membership.role,
            db: tx,
          },
        }),
      membership.workspaceId,
    );
  },
);

// Owner/admin-only operations (API keys, webhooks, member management).
export const adminActionClient = workspaceActionClient.use(
  async ({ next, ctx }) => {
    if (ctx.role !== "owner" && ctx.role !== "admin") {
      throw new ActionError("Only owners and admins can do this");
    }
    return next({ ctx });
  },
);

export { db as dbAdmin };
