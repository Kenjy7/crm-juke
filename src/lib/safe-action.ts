import "server-only";
import { eq } from "drizzle-orm";
import { createSafeActionClient } from "next-safe-action";
import { db, withRLS } from "@/lib/db";
import { workspaceMembers } from "@/lib/db/schema";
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
    if (e instanceof ActionError) return e.message;
    if (process.env.NODE_ENV !== "production") {
      console.error("[action error]", e);
    }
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
    return withRLS(ctx.userId, async (tx) => {
      const [membership] = await tx
        .select({
          workspaceId: workspaceMembers.workspaceId,
          role: workspaceMembers.role,
        })
        .from(workspaceMembers)
        .where(eq(workspaceMembers.userId, ctx.userId))
        .limit(1);

      if (!membership) throw new ActionError("No workspace found");

      // Viewers are read-only — block every action wrapped in this client.
      // This is intentionally blanket: anything that goes through
      // workspaceActionClient is a mutation by convention.
      if (membership.role === "viewer") {
        throw new ActionError(
          "Your role is read-only. Ask an admin to upgrade you to make changes.",
        );
      }

      return next({
        ctx: {
          ...ctx,
          workspaceId: membership.workspaceId,
          role: membership.role,
          db: tx,
        },
      });
    });
  },
);

export { db as dbAdmin };
