import "server-only";
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  isNotNull,
  or,
  sql,
} from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";
import { kbArticles } from "@/lib/db/schema";
import type { KbStatus } from "./schemas";

export type KbStatusFilter = KbStatus | "all";

const LIST_COLUMNS = {
  id: kbArticles.id,
  title: kbArticles.title,
  slug: kbArticles.slug,
  excerpt: kbArticles.excerpt,
  category: kbArticles.category,
  keywords: kbArticles.keywords,
  status: kbArticles.status,
  updatedAt: kbArticles.updatedAt,
} as const;

export async function listArticles(
  opts: { status?: KbStatusFilter; category?: string; query?: string } = {},
) {
  const user = await requireUser();
  return withRLS(user.id, (tx) => {
    const conditions = [];
    if (opts.status && opts.status !== "all") {
      conditions.push(eq(kbArticles.status, opts.status));
    }
    if (opts.category) {
      conditions.push(eq(kbArticles.category, opts.category));
    }
    if (opts.query) {
      const like = `%${opts.query}%`;
      conditions.push(
        or(
          ilike(kbArticles.title, like),
          ilike(kbArticles.excerpt, like),
          ilike(kbArticles.body, like),
          sql`array_to_string(${kbArticles.keywords}, ' ') ilike ${like}`,
        ),
      );
    }

    return tx
      .select(LIST_COLUMNS)
      .from(kbArticles)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(kbArticles.updatedAt))
      .limit(200);
  });
}

export type KbArticleListRow = Awaited<ReturnType<typeof listArticles>>[number];

export async function countArticlesByStatus(): Promise<
  Record<KbStatus, number>
> {
  const user = await requireUser();
  const rows = await withRLS(user.id, (tx) =>
    tx
      .select({ status: kbArticles.status, value: count() })
      .from(kbArticles)
      .groupBy(kbArticles.status),
  );

  const out: Record<KbStatus, number> = {
    draft: 0,
    published: 0,
    archived: 0,
  };
  for (const r of rows) out[r.status] = r.value;
  return out;
}

export async function listArticleCategories(): Promise<string[]> {
  const user = await requireUser();
  const rows = await withRLS(user.id, (tx) =>
    tx
      .selectDistinct({ category: kbArticles.category })
      .from(kbArticles)
      .where(isNotNull(kbArticles.category))
      .orderBy(asc(kbArticles.category)),
  );
  return rows
    .map((r) => r.category)
    .filter((c): c is string => c !== null && c !== "");
}

export async function getArticle(id: string) {
  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const [row] = await tx
      .select()
      .from(kbArticles)
      .where(eq(kbArticles.id, id))
      .limit(1);
    return row ?? null;
  });
}

// Powers the lookup panel next to a ticket: published articles only, since
// a draft isn't an answer you want to paste to a customer.
export async function searchPublishedArticles(query: string, limit = 5) {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const user = await requireUser();
  const like = `%${trimmed}%`;
  return withRLS(user.id, (tx) =>
    tx
      .select({
        id: kbArticles.id,
        title: kbArticles.title,
        excerpt: kbArticles.excerpt,
        category: kbArticles.category,
      })
      .from(kbArticles)
      .where(
        and(
          eq(kbArticles.status, "published"),
          or(
            ilike(kbArticles.title, like),
            ilike(kbArticles.excerpt, like),
            ilike(kbArticles.body, like),
            sql`array_to_string(${kbArticles.keywords}, ' ') ilike ${like}`,
          ),
        ),
      )
      .orderBy(desc(kbArticles.updatedAt))
      .limit(limit),
  );
}
