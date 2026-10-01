import "server-only";
import { desc, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { workspaceMembers, workspaces } from "@/lib/db/schema";

// Every user has a personal workspace (signup trigger) and possibly others
// they were invited to. The workspace a request acts on is chosen
// explicitly — via this cookie — and validated against the user's
// memberships. withRLS() hands it to Postgres so RLS only exposes that one
// workspace, even for query helpers that don't filter on workspace_id.

export const ACTIVE_WORKSPACE_COOKIE = "crm_ws";

export type Membership = {
  workspaceId: string;
  workspaceName: string;
  role: "owner" | "admin" | "member" | "viewer";
};

/**
 * All memberships of a user. Uses the service connection: the user id comes
 * from a verified session and the filter is on that id only.
 */
export async function listMemberships(userId: string): Promise<Membership[]> {
  return db
    .select({
      workspaceId: workspaceMembers.workspaceId,
      workspaceName: workspaces.name,
      role: workspaceMembers.role,
    })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(eq(workspaceMembers.userId, userId))
    // Most recently joined first: an invited teammate lands in the team
    // workspace rather than their empty personal one.
    .orderBy(desc(workspaceMembers.createdAt), workspaceMembers.workspaceId);
}

async function readCookie(): Promise<string | null> {
  try {
    const store = await cookies();
    return store.get(ACTIVE_WORKSPACE_COOKIE)?.value ?? null;
  } catch {
    // Outside a request (cron, scripts): no active workspace.
    return null;
  }
}

// Per-request memo, keyed on the request's cookie store.
const memo = new WeakMap<object, Map<string, Promise<Membership | null>>>();

async function resolve(userId: string): Promise<Membership | null> {
  const memberships = await listMemberships(userId);
  if (memberships.length === 0) return null;
  const wanted = await readCookie();
  return memberships.find((m) => m.workspaceId === wanted) ?? memberships[0]!;
}

/** The workspace this request acts on, or null when the user has none. */
export async function resolveActiveWorkspace(
  userId: string,
): Promise<Membership | null> {
  let store: object | null = null;
  try {
    store = await cookies();
  } catch {
    store = null;
  }
  if (!store) return resolve(userId);

  let perUser = memo.get(store);
  if (!perUser) {
    perUser = new Map();
    memo.set(store, perUser);
  }
  let pending = perUser.get(userId);
  if (!pending) {
    pending = resolve(userId);
    perUser.set(userId, pending);
  }
  return pending;
}

export async function setActiveWorkspaceCookie(workspaceId: string) {
  const store = await cookies();
  store.set(ACTIVE_WORKSPACE_COOKIE, workspaceId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}
