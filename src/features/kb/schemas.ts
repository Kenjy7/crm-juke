import { z } from "zod";

export const KB_STATUSES = ["draft", "published", "archived"] as const;
export type KbStatus = (typeof KB_STATUSES)[number];

export const KB_STATUS_LABELS: Record<KbStatus, string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived",
};

export const articleFormSchema = z.object({
  title: z.string().trim().min(1, "Required").max(200),
  excerpt: z.string().trim().max(500),
  body: z.string().trim().min(1, "An article needs a body").max(50_000),
  category: z.string().trim().max(60),
  // Comma-separated in the form; split server-side. Keywords are the words
  // a colleague would search for but that don't appear in the title.
  keywords: z.string().trim().max(500),
  status: z.enum(KB_STATUSES),
});

export type ArticleFormValues = z.output<typeof articleFormSchema>;

export const updateArticleSchema = articleFormSchema.extend({ id: z.uuid() });

export const idSchema = z.object({ id: z.uuid() });

export const searchArticlesSchema = z.object({
  query: z.string().trim().max(200),
});

export function parseKeywords(raw: string): string[] {
  const seen = new Set<string>();
  for (const part of raw.split(",")) {
    const k = part.trim().toLowerCase();
    if (k) seen.add(k);
  }
  return [...seen].slice(0, 25);
}

// Slugs are only used to keep URLs and exports readable; the uuid stays the
// key, so a collision just needs a suffix rather than a hard failure.
export function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return base || "article";
}
