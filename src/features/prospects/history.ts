import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import type { Db, Tx } from "@/lib/db";
import { contacts, prospects } from "@/lib/db/schema";
import type { ReviewedProspect } from "./learning";

// Enough to learn from without loading a workspace's whole history.
const HISTORY_LIMIT = 3000;

/** Every prospect you added or dismissed, newest review first. */
export function selectReviewHistory(db: Db | Tx, workspaceId: string) {
  return db
    .select({
      status: prospects.status,
      dismissReason: prospects.dismissReason,
      leadStatus: contacts.leadStatus,
      searchId: prospects.searchId,
      category: prospects.category,
      city: prospects.city,
      postalCode: prospects.postalCode,
      website: prospects.website,
      phone: prospects.phone,
      email: prospects.email,
    })
    .from(prospects)
    .leftJoin(contacts, eq(contacts.id, prospects.contactId))
    .where(
      and(
        eq(prospects.workspaceId, workspaceId),
        inArray(prospects.status, ["added", "dismissed"]),
      ),
    )
    .orderBy(desc(sql`coalesce(${prospects.reviewedAt}, ${prospects.updatedAt})`))
    .limit(HISTORY_LIMIT) as Promise<ReviewedProspect[]>;
}
