// One-off repair for a database that was built with `drizzle-kit push`
// instead of `drizzle-kit migrate`. Run it with
//   npx tsx -r ./scripts/script-env.cjs scripts/baseline-migrations.ts
// and then `pnpm db:migrate` as usual. Delete this file once it has run.
//
// The situation it fixes: `push` applies schema.ts straight to the database
// without writing anything to drizzle.__drizzle_migrations. The migration
// files then look pending while their objects already exist, so every
// `migrate` run dies on "already exists" (exit 1, no visible error).
//
// It only registers migrations that the database provably already has: each
// pending file is replayed inside a transaction that is always rolled back.
// A file that errors on a duplicate object is recorded as applied; one that
// replays cleanly is left alone so `migrate` can apply it for real.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";

type JournalEntry = { idx: number; when: number; tag: string };

const sql = postgres(process.env.DIRECT_URL!, { max: 1 });

async function main() {
  const journal = JSON.parse(
    readFileSync("drizzle/meta/_journal.json", "utf8"),
  ) as { entries: JournalEntry[] };

  const registered = new Set(
    (
      await sql<{ created_at: string }[]>`
        SELECT created_at FROM drizzle.__drizzle_migrations`
    ).map((r) => String(r.created_at)),
  );

  const pending = journal.entries.filter(
    (e) => !registered.has(String(e.when)),
  );
  if (pending.length === 0) {
    console.log("Nothing pending — bookkeeping is already in sync.");
    return;
  }

  for (const entry of pending) {
    const raw = readFileSync(`drizzle/${entry.tag}.sql`, "utf8");
    const statements = raw
      .split("--> statement-breakpoint")
      .map((s) => s.trim())
      .filter(Boolean);

    let alreadyApplied = false;
    try {
      await sql.begin(async (tx) => {
        for (const statement of statements) await tx.unsafe(statement);
        throw new Error("__rollback__");
      });
    } catch (err) {
      const e = err as { message: string };
      if (e.message !== "__rollback__") {
        alreadyApplied = /already exists|duplicate/i.test(e.message);
        if (!alreadyApplied) {
          console.log(`${entry.tag}: replay failed — ${e.message}`);
          continue;
        }
      }
    }

    if (!alreadyApplied) {
      console.log(`${entry.tag}: not in the database yet — left for migrate`);
      continue;
    }

    // Drizzle hashes the file with LF line endings, whatever git checked out.
    const hash = createHash("sha256")
      .update(raw.replace(/\r\n/g, "\n"))
      .digest("hex");
    await sql`
      INSERT INTO drizzle.__drizzle_migrations (hash, created_at)
      VALUES (${hash}, ${entry.when})`;
    console.log(`${entry.tag}: recorded as applied`);
  }

  console.log("\nDone. Now run: pnpm db:migrate");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => sql.end());
