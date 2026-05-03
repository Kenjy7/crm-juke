import "server-only";
import { eq } from "drizzle-orm";
import { requireUser, requireWorkspace } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { workspaceSubscriptions } from "@/lib/db/schema";

export async function getCurrentSubscription() {
  const user = await requireUser();
  const { workspaceId } = await requireWorkspace();

  return withRLS(user.id, async (tx) => {
    const [row] = await tx
      .select()
      .from(workspaceSubscriptions)
      .where(eq(workspaceSubscriptions.workspaceId, workspaceId))
      .limit(1);
    return row ?? null;
  });
}

export type CurrentSubscription = Awaited<
  ReturnType<typeof getCurrentSubscription>
>;

export type SubscriptionStanding =
  | { state: "trialing"; trialEndsAt: Date | null }
  | { state: "active" }
  | { state: "past_due" }
  | { state: "canceled"; cancelAtPeriodEnd: boolean }
  | { state: "none" };

export function describeStanding(
  sub: CurrentSubscription,
): SubscriptionStanding {
  if (!sub) return { state: "none" };
  if (sub.status === "trialing") {
    return { state: "trialing", trialEndsAt: sub.trialEndsAt };
  }
  if (sub.status === "past_due" || sub.status === "unpaid") {
    return { state: "past_due" };
  }
  if (sub.status === "canceled" || sub.status === "incomplete_expired") {
    return { state: "canceled", cancelAtPeriodEnd: sub.cancelAtPeriodEnd };
  }
  return { state: "active" };
}

/**
 * Truthy when the workspace can use paid features. Trialing counts as
 * active so we don't lock people out during the 14-day window.
 */
export function isWorkspaceActive(sub: CurrentSubscription): boolean {
  if (!sub) return false;
  return (
    sub.status === "active" ||
    sub.status === "trialing" ||
    // Past-due gets a grace period — don't lock the workspace immediately
    // (Stripe will retry the charge for ~3 weeks before giving up).
    sub.status === "past_due"
  );
}
