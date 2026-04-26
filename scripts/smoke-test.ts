import { config } from "dotenv";
config({ path: ".env.local" });

import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { workspaces } from "../src/lib/db/schema";

const FAKE_USER = "00000000-0000-0000-0000-000000000000";

async function main() {
  const url = process.env.DIRECT_URL!;
  const client = postgres(url, { prepare: false, max: 1 });
  const db = drizzle(client, { casing: "snake_case" });

  console.log("\n[1] Connected.");

  console.log("\n[2] Tables in public schema:");
  const tables = await db.execute<{ table_name: string }>(
    sql`select table_name from information_schema.tables where table_schema = 'public' order by table_name`,
  );
  for (const r of tables) console.log("    -", r.table_name);

  console.log("\n[3] is_workspace_member function exists:");
  const fns = await db.execute<{ proname: string }>(
    sql`select proname from pg_proc where proname = 'is_workspace_member'`,
  );
  console.log(fns.length > 0 ? "    ✓ yes" : "    ✗ MISSING");

  console.log("\n[4] handle_new_user trigger exists:");
  const trig = await db.execute<{ tgname: string }>(
    sql`select tgname from pg_trigger where tgname = 'on_auth_user_created'`,
  );
  console.log(trig.length > 0 ? "    ✓ yes" : "    ✗ MISSING");

  console.log("\n[5] As postgres (RLS bypassed) — count workspaces:");
  const allWs = await db.select().from(workspaces);
  console.log(`    count = ${allWs.length}`);

  console.log("\n[6] As fake authenticated user (RLS active) — must return 0:");
  await db.transaction(async (tx) => {
    const claims = JSON.stringify({ sub: FAKE_USER, role: "authenticated" });
    await tx.execute(sql`set local role authenticated`);
    await tx.execute(
      sql`select set_config('request.jwt.claims', ${claims}, true)`,
    );
    const visible = await tx.select().from(workspaces);
    console.log(`    visible to fake user = ${visible.length}`);
    console.log(
      visible.length === 0
        ? "    ✓ RLS blocks unrelated users"
        : "    ✗ RLS LEAKING — investigate",
    );
  });

  await client.end();
  console.log("\nDone.\n");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
