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

const queryClient =
  globalForDb.__pgClient ??
  postgres(env.DATABASE_URL, {
    prepare: false,
    max: 5,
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
