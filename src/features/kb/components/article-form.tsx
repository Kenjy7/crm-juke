"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import {
  createArticleAction,
  updateArticleAction,
} from "@/features/kb/actions";
import {
  KB_STATUS_LABELS,
  KB_STATUSES,
  type ArticleFormValues,
  type KbStatus,
  articleFormSchema,
} from "@/features/kb/schemas";
import type { KbArticle } from "@/lib/db/schema";

const empty: ArticleFormValues = {
  title: "",
  excerpt: "",
  body: "",
  category: "",
  keywords: "",
  status: "draft",
};

function defaultsFromArticle(a: KbArticle): ArticleFormValues {
  return {
    title: a.title,
    excerpt: a.excerpt ?? "",
    body: a.body,
    category: a.category ?? "",
    keywords: a.keywords.join(", "),
    status: a.status,
  };
}

export function ArticleForm({
  mode,
  article,
  categories,
}: {
  mode: "create" | "edit";
  article?: KbArticle;
  categories: string[];
}) {
  const router = useRouter();

  const form = useForm<ArticleFormValues>({
    resolver: zodResolver(articleFormSchema),
    defaultValues:
      mode === "edit" && article ? defaultsFromArticle(article) : empty,
  });

  const create = useAction(createArticleAction, {
    onSuccess({ data }) {
      toast.success("Article created");
      router.push(data ? `/kb/${data.id}` : "/kb");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const update = useAction(updateArticleAction, {
    onSuccess({ data }) {
      toast.success("Article saved");
      router.push(data ? `/kb/${data.id}` : "/kb");
    },
    onError({ error }) {
      if (error.serverError) toast.error(error.serverError);
    },
  });

  const isPending = create.isExecuting || update.isExecuting;

  const onSubmit = form.handleSubmit((values) => {
    if (mode === "edit" && article) {
      update.execute({ ...values, id: article.id });
    } else {
      create.execute(values);
    }
  });

  const { errors } = form.formState;
  const status = form.watch("status");

  return (
    <form onSubmit={onSubmit} noValidate className="max-w-3xl">
      <FieldGroup>
        <Field data-invalid={!!errors.title}>
          <FieldLabel htmlFor="title">Title *</FieldLabel>
          <Input
            id="title"
            autoFocus
            placeholder="How do I reset a customer's portal link?"
            {...form.register("title")}
          />
          <FieldError>{errors.title?.message}</FieldError>
        </Field>

        <Field>
          <FieldLabel htmlFor="excerpt">Short answer</FieldLabel>
          <Textarea
            id="excerpt"
            rows={2}
            placeholder="The one-line version, shown in search results."
            {...form.register("excerpt")}
          />
        </Field>

        <Field data-invalid={!!errors.body}>
          <FieldLabel htmlFor="body">Article *</FieldLabel>
          <Textarea
            id="body"
            rows={16}
            className="font-mono text-sm"
            placeholder={
              "Steps, context, and anything a colleague needs to answer this without asking."
            }
            {...form.register("body")}
          />
          <FieldError>{errors.body?.message}</FieldError>
        </Field>

        <div className="grid gap-4 sm:grid-cols-3">
          <Field>
            <FieldLabel htmlFor="category">Category</FieldLabel>
            <Input
              id="category"
              list="kb-categories"
              placeholder="Billing"
              {...form.register("category")}
            />
            <datalist id="kb-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>

          <Field>
            <FieldLabel htmlFor="keywords">Keywords</FieldLabel>
            <Input
              id="keywords"
              placeholder="refund, credit note"
              {...form.register("keywords")}
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="status">Status</FieldLabel>
            <Select
              value={status}
              onValueChange={(v) =>
                form.setValue("status", v as KbStatus, { shouldDirty: true })
              }
            >
              <SelectTrigger id="status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KB_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {KB_STATUS_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
      </FieldGroup>

      <div className="mt-6 flex items-center gap-2">
        <Button type="submit" disabled={isPending}>
          {isPending
            ? "Saving…"
            : mode === "create"
              ? "Create article"
              : "Save changes"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={isPending}
          render={<Link href={article ? `/kb/${article.id}` : "/kb"} />}
        >
          Cancel
        </Button>
        {status !== "published" && (
          <p className="text-muted-foreground ml-auto text-xs">
            Only published articles show up when searching from a ticket.
          </p>
        )}
      </div>
    </form>
  );
}
