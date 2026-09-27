import "server-only";
import { desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { notes } from "@/lib/db/schema";
import type { NoteRelatedType } from "./schemas";

export async function listNotesFor(
  relatedType: NoteRelatedType,
  relatedId: string,
) {
  const user = await requireUser();
  const column =
    relatedType === "contact"
      ? notes.contactId
      : relatedType === "company"
        ? notes.companyId
        : notes.dealId;

  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(notes)
      .where(eq(column, relatedId))
      .orderBy(desc(notes.occurredAt), desc(notes.createdAt)),
  );
}
