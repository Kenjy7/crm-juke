"use server";

import { and, eq, like } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { kbArticles } from "@/lib/db/schema";
import { orNull } from "@/lib/form-helpers";
import {
  ActionError,
  authActionClient,
  workspaceActionClient,
} from "@/lib/safe-action";
import { searchPublishedArticles } from "./queries";
import {
  type ArticleFormValues,
  articleFormSchema,
  idSchema,
  parseKeywords,
  searchArticlesSchema,
  slugify,
  updateArticleSchema,
} from "./schemas";

type Tx = Parameters<
  Parameters<typeof workspaceActionClient.action>[0]
>[0]["ctx"]["db"];

// Slugs are unique per workspace. Rather than retrying on conflict we look
// at the slugs already taken by that stem and pick the next free suffix.
async function uniqueSlug(
  tx: Tx,
  title: string,
  excludeId?: string,
): Promise<string> {
  const base = slugify(title);
  const rows = await tx
    .select({ id: kbArticles.id, slug: kbArticles.slug })
    .from(kbArticles)
    .where(like(kbArticles.slug, `${base}%`));

  const taken = new Set(
    rows.filter((r) => r.id !== excludeId).map((r) => r.slug),
  );
  if (!taken.has(base)) return base;

  for (let i = 2; i < 500; i++) {
    const candidate = `${base}-${i}`;
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}-${Date.now()}`;
}

function toRow(input: ArticleFormValues) {
  return {
    title: input.title.trim(),
    excerpt: orNull(input.excerpt),
    body: input.body.trim(),
    category: orNull(input.category),
    keywords: parseKeywords(input.keywords),
    status: input.status,
  };
}

export const createArticleAction = workspaceActionClient
  .inputSchema(articleFormSchema)
  .action(async ({ parsedInput, ctx }) => {
    const row = toRow(parsedInput);
    const slug = await uniqueSlug(ctx.db, row.title);

    const [created] = await ctx.db
      .insert(kbArticles)
      .values({
        ...row,
        slug,
        workspaceId: ctx.workspaceId,
        createdById: ctx.userId,
        updatedById: ctx.userId,
        publishedAt: row.status === "published" ? new Date() : null,
      })
      .returning({ id: kbArticles.id });

    if (!created) throw new ActionError("Failed to create article");

    revalidatePath("/kb");
    return { id: created.id };
  });

export const updateArticleAction = workspaceActionClient
  .inputSchema(updateArticleSchema)
  .action(async ({ parsedInput, ctx }) => {
    const { id, ...rest } = parsedInput;
    const row = toRow(rest);

    const [existing] = await ctx.db
      .select({
        title: kbArticles.title,
        slug: kbArticles.slug,
        publishedAt: kbArticles.publishedAt,
      })
      .from(kbArticles)
      .where(
        and(eq(kbArticles.id, id), eq(kbArticles.workspaceId, ctx.workspaceId)),
      )
      .limit(1);

    if (!existing) throw new ActionError("Article not found");

    // Only re-slug on a real title change, so links people have pasted in
    // chat keep working when someone fixes a typo in the body.
    const slug =
      existing.title === row.title
        ? existing.slug
        : await uniqueSlug(ctx.db, row.title, id);

    await ctx.db
      .update(kbArticles)
      .set({
        ...row,
        slug,
        updatedById: ctx.userId,
        publishedAt:
          row.status === "published"
            ? (existing.publishedAt ?? new Date())
            : existing.publishedAt,
      })
      .where(
        and(eq(kbArticles.id, id), eq(kbArticles.workspaceId, ctx.workspaceId)),
      );

    revalidatePath("/kb");
    revalidatePath(`/kb/${id}`);
    return { id };
  });

export const deleteArticleAction = workspaceActionClient
  .inputSchema(idSchema)
  .action(async ({ parsedInput, ctx }) => {
    await ctx.db
      .delete(kbArticles)
      .where(
        and(
          eq(kbArticles.id, parsedInput.id),
          eq(kbArticles.workspaceId, ctx.workspaceId),
        ),
      );

    revalidatePath("/kb");
    return { id: parsedInput.id };
  });

// Read-only, so it runs on the auth client rather than the workspace one —
// viewers are blocked from mutations but must still be able to look things
// up while handling a ticket.
export const searchArticlesAction = authActionClient
  .inputSchema(searchArticlesSchema)
  .action(async ({ parsedInput }) => {
    const results = await searchPublishedArticles(parsedInput.query);
    return { results };
  });
