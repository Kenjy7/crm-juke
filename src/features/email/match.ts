import "server-only";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { Db } from "@/lib/db";
import { contacts } from "@/lib/db/schema";

// Matches an inbound email to a contact in the workspace by checking
// every recipient/sender candidate against the contacts table. We
// prefer the first matching contact in iteration order — the caller
// passes addresses with the most-specific candidate first.
export async function matchContactByEmail(
  db: Db | Parameters<Parameters<Db["transaction"]>[0]>[0],
  workspaceId: string,
  emails: string[],
): Promise<{ id: string; companyId: string | null } | null> {
  const normalised = Array.from(
    new Set(
      emails
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e.length > 0),
    ),
  );
  if (normalised.length === 0) return null;

  const rows = await db
    .select({ id: contacts.id, email: contacts.email, companyId: contacts.companyId })
    .from(contacts)
    .where(
      and(
        eq(contacts.workspaceId, workspaceId),
        isNull(contacts.deletedAt),
        inArray(contacts.email, normalised),
      ),
    );
  if (rows.length === 0) return null;

  for (const candidate of normalised) {
    const hit = rows.find((r) => (r.email ?? "").toLowerCase() === candidate);
    if (hit) return { id: hit.id, companyId: hit.companyId ?? null };
  }
  return null;
}
