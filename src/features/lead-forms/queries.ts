import "server-only";
import { and, asc, desc, eq } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { db, withRLS } from "@/lib/db";
import { leadForms, leadSubmissions } from "@/lib/db/schema";

export async function listLeadForms() {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(leadForms)
      .orderBy(asc(leadForms.name)),
  );
}

export async function getLeadForm(id: string) {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [row] = await tx
      .select()
      .from(leadForms)
      .where(eq(leadForms.id, id))
      .limit(1);
    return row ?? null;
  });
}

export async function listSubmissionsFor(formId: string) {
  const user = await requireUser();
  return withRLS(user.id, (tx) =>
    tx
      .select()
      .from(leadSubmissions)
      .where(eq(leadSubmissions.formId, formId))
      .orderBy(desc(leadSubmissions.createdAt))
      .limit(100),
  );
}

// Public lookup — bypasses RLS, used by /f/[slug] and the submit endpoint.
export async function getLeadFormBySlug(slug: string) {
  if (!slug) return null;
  const [row] = await db
    .select()
    .from(leadForms)
    .where(and(eq(leadForms.slug, slug), eq(leadForms.enabled, true)))
    .limit(1);
  return row ?? null;
}
