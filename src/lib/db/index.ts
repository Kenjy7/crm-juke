import "server-only";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@/env";
import * as schema from "./schema";

// Cache the postgres-js client across HMR reloads in dev so we don't
// exhaust Supabase's connection limit each time a module is re-imported.
const globalForDb = globalThis as unknown as {
  __pgClient?: ReturnType<typeof postgres>;
};

// IMPORTANT — DATABASE_URL must point to Supabase's *session* pooler
// (port 6543, with `pgbouncer=true`). Our `withRLS()` pattern uses
// `set local request.jwt.claims = ...`, which requires session-level
// connection affinity. The standard transaction-mode pooler will leak
// claims between users and break tenant isolation.
//
// `max` is per function instance. The app layout alone fires ~10 RLS
// transactions in parallel (command index, notifications, memberships);
// at `max: 3` they queued up and every page paid ~1s extra. Supabase Free
// has 200 pooler slots — at `max: 10` that's ~20 concurrent function
// instances before exhaustion, plenty for a small team.
const queryClient =
  globalForDb.__pgClient ??
  postgres(env.DATABASE_URL, {
    prepare: false, // required by pgbouncer
    max: 10,
    idle_timeout: 20, // close idle connections after 20s
    connect_timeout: 10,
  });

if (process.env.NODE_ENV !== "production") {
  globalForDb.__pgClient = queryClient;
}

export const db = drizzle(queryClient, {
  schema,
  casing: "snake_case",
});

export type Db = typeof db;

type TxArg = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** A transaction handle — what every query helper runs against. */
export type Tx = TxArg;

/**
 * Runs `fn` as the given user with RLS enforced, scoped to one workspace.
 *
 * `workspaceId` defaults to the request's active workspace (see
 * lib/active-workspace). It is passed to Postgres as `app.workspace_id`;
 * the membership helpers in RLS then only accept that workspace, so a user
 * in several workspaces never sees — or writes into — the others. Pass
 * `null` to deliberately run unscoped (e.g. before a workspace is chosen).
 */
export async function withRLS<T>(
  userId: string,
  fn: (tx: TxArg) => Promise<T>,
  workspaceId?: string | null,
): Promise<T> {
  let scope = workspaceId;
  if (scope === undefined) {
    const { resolveActiveWorkspace } = await import("@/lib/active-workspace");
    scope = (await resolveActiveWorkspace(userId))?.workspaceId ?? null;
  }
  return db.transaction(async (tx) => {
    const claims = JSON.stringify({ sub: userId, role: "authenticated" });
    await tx.execute(
      sql`select set_config('role', 'authenticated', true), set_config('request.jwt.claims', ${claims}, true), set_config('app.workspace_id', ${scope ?? ""}, true)`,
    );
    return fn(tx);
  });
}

export { schema };
