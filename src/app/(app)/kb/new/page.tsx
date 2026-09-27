import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { ArticleForm } from "@/features/kb/components/article-form";
import { listArticleCategories } from "@/features/kb/queries";

export default async function NewArticlePage() {
  const categories = await listArticleCategories();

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
          title="New article"
          description="Answer it once, properly, so nobody has to answer it again."
        />
      </div>

      <ArticleForm mode="create" categories={categories} />
    </div>
  );
}
