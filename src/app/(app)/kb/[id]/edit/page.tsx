import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { ArticleForm } from "@/features/kb/components/article-form";
import { getArticle, listArticleCategories } from "@/features/kb/queries";

export default async function EditArticlePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [article, categories] = await Promise.all([
    getArticle(id),
    listArticleCategories(),
  ]);
  if (!article) notFound();

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 mb-2"
          render={<Link href={`/kb/${article.id}`} />}
        >
          <ArrowLeft className="size-4" />
          Back to article
        </Button>
        <PageHeader title="Edit article" description={article.title} />
      </div>

      <ArticleForm mode="edit" article={article} categories={categories} />
    </div>
  );
}
