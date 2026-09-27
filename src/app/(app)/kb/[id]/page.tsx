import { ArrowLeft, Pencil } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { ArticleDeleteButton } from "@/features/kb/components/article-delete-button";
import { getArticle } from "@/features/kb/queries";
import { KB_STATUS_LABELS } from "@/features/kb/schemas";
import { formatDate } from "@/lib/format";

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const article = await getArticle(id);
  if (!article) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 mb-2"
          render={<Link href="/kb" />}
        >
          <ArrowLeft className="size-4" />
          Knowledge base
        </Button>
        <PageHeader
          eyebrow={article.category ?? "Article"}
          title={article.title}
          description={article.excerpt ?? undefined}
          badges={
            article.status !== "published" ? (
              <span className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 text-xs uppercase">
                {KB_STATUS_LABELS[article.status]}
              </span>
            ) : undefined
          }
          actions={
            <>
              <Button
                variant="outline"
                render={<Link href={`/kb/${article.id}/edit`} />}
              >
                <Pencil className="size-4" />
                Edit
              </Button>
              <ArticleDeleteButton id={article.id} />
            </>
          }
        />
      </div>

      <article className="bg-card ring-foreground/10 rounded-xl p-5 ring-1">
        <p className="text-sm leading-relaxed whitespace-pre-wrap">
          {article.body}
        </p>
      </article>

      <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span>Last updated {formatDate(article.updatedAt)}</span>
        {article.publishedAt && (
          <span>Published {formatDate(article.publishedAt)}</span>
        )}
        {article.keywords.length > 0 && (
          <span>Keywords: {article.keywords.join(", ")}</span>
        )}
      </div>
    </div>
  );
}
