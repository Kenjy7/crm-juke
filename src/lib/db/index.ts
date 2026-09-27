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
// `max` is per function instance. Supabase Free has 200 pooler slots —
// at `max: 3` that's ~65 concurrent function instances before exhaustion,
// which is enough for our 100-concurrent-user target.
const queryClient =
  globalForDb.__pgClient ??
  postgres(env.DATABASE_URL, {
    prepare: false, // required by pgbouncer
    max: 3,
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

export async function withRLS<T>(
  userId: string,
  fn: (tx: TxArg) => Promise<T>,
): Promise<T> {
  return db.transaction(async (tx) => {
    const claims = JSON.stringify({ sub: userId, role: "authenticated" });
    await tx.execute(
      sql`select set_config('role', 'authenticated', true), set_config('request.jwt.claims', ${claims}, true)`,
    );
    return fn(tx);
  });
}

export { schema };
