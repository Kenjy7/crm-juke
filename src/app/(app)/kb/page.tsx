import { BookOpen, Plus } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/app/empty-state";
import { FilterTabs } from "@/components/app/filter-tabs";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  countArticlesByStatus,
  listArticleCategories,
  listArticles,
  type KbStatusFilter,
} from "@/features/kb/queries";
import { KB_STATUS_LABELS, type KbStatus } from "@/features/kb/schemas";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const STATUS_VALUES: KbStatusFilter[] = [
  "published",
  "draft",
  "archived",
  "all",
];

const isStatus = (v: string | undefined): v is KbStatusFilter =>
  STATUS_VALUES.includes(v as KbStatusFilter);

function hrefFor(status: KbStatusFilter, category?: string, query?: string) {
  const params = new URLSearchParams();
  if (status !== "published") params.set("status", status);
  if (category) params.set("category", category);
  if (query) params.set("q", query);
  const qs = params.toString();
  return qs ? `/kb?${qs}` : "/kb";
}

export default async function KnowledgeBasePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; category?: string; q?: string }>;
}) {
  const params = await searchParams;
  const status: KbStatusFilter = isStatus(params.status)
    ? params.status
    : "published";
  const category = params.category?.trim() || undefined;
  const query = params.q?.trim() || undefined;

  const [counts, categories, rows] = await Promise.all([
    countArticlesByStatus(),
    listArticleCategories(),
    listArticles({ status, category, query }),
  ]);

  const total = counts.draft + counts.published + counts.archived;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Knowledge base"
        description="The standing answers your team reaches for while handling tickets."
        actions={
          <Button render={<Link href="/kb/new" />}>
            <Plus className="size-4" />
            New article
          </Button>
        }
      />

      {total > 0 && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <FilterTabs
              active={status}
              items={(["published", "draft", "archived", "all"] as const).map(
                (s) => ({
                  value: s,
                  label: s === "all" ? "All" : KB_STATUS_LABELS[s as KbStatus],
                  href: hrefFor(s, category, query),
                  count: s === "all" ? total : counts[s as KbStatus],
                }),
              )}
            />
            <form action="/kb" className="flex items-center gap-2">
              {status !== "published" && (
                <input type="hidden" name="status" value={status} />
              )}
              {category && (
                <input type="hidden" name="category" value={category} />
              )}
              <Input
                name="q"
                defaultValue={query ?? ""}
                placeholder="Search articles…"
                className="h-9 w-56"
                aria-label="Search articles"
              />
              <Button type="submit" variant="outline" size="sm">
                Search
              </Button>
            </form>
          </div>

          {categories.length > 0 && (
            <div className="flex flex-wrap gap-1">
              <Link
                href={hrefFor(status, undefined, query)}
                className={cn(
                  "rounded-md px-2 py-0.5 text-xs",
                  !category
                    ? "bg-secondary text-secondary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                All categories
              </Link>
              {categories.map((c) => (
                <Link
                  key={c}
                  href={hrefFor(status, c, query)}
                  className={cn(
                    "rounded-md px-2 py-0.5 text-xs",
                    category === c
                      ? "bg-secondary text-secondary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {c}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {total === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No articles yet"
          description="Write down the answer once — the next person handling the same question finds it here instead of asking you."
          action={
            <Button variant="outline" render={<Link href="/kb/new" />}>
              <Plus className="size-4" />
              Write your first article
            </Button>
          }
        />
      ) : rows.length === 0 ? (
        <p className="text-muted-foreground rounded-lg border border-dashed py-12 text-center text-sm">
          {query
            ? `Nothing found for "${query}".`
            : "No articles match this filter."}
        </p>
      ) : (
        <ul className="divide-border/60 divide-y rounded-lg border">
          {rows.map((a) => (
            <li key={a.id} className="hover:bg-muted/40">
              <Link
                href={`/kb/${a.id}`}
                className="flex flex-col gap-1 px-4 py-3"
              >
                <div className="flex items-center gap-2">
                  <span className="font-medium">{a.title}</span>
                  {a.status !== "published" && (
                    <span className="text-muted-foreground rounded bg-muted px-1.5 py-0.5 text-[10px] uppercase">
                      {KB_STATUS_LABELS[a.status]}
                    </span>
                  )}
                  <span className="text-muted-foreground ml-auto text-xs tabular-nums">
                    {formatDate(a.updatedAt)}
                  </span>
                </div>
                {a.excerpt && (
                  <p className="text-muted-foreground line-clamp-2 text-sm">
                    {a.excerpt}
                  </p>
                )}
                {a.category && (
                  <p className="text-muted-foreground text-xs">{a.category}</p>
                )}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
