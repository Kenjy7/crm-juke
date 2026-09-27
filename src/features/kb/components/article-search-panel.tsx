"use client";

import { BookOpen, Search } from "lucide-react";
import { useAction } from "next-safe-action/hooks";
import Link from "next/link";
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { searchArticlesAction } from "@/features/kb/actions";

// Sits next to a ticket so an agent can find the standing answer without
// leaving the conversation. Searching is explicit (submit, not keystroke)
// to keep it to one request per question asked.
export function ArticleSearchPanel() {
  const [query, setQuery] = useState("");
  const search = useAction(searchArticlesAction);

  const results = search.result.data?.results ?? [];
  const searched = search.hasSucceeded && query.trim().length >= 2;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <BookOpen className="size-4" />
          Knowledge base
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            search.execute({ query });
          }}
          className="flex items-center gap-2"
        >
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search answers…"
            aria-label="Search knowledge base"
          />
          <button
            type="submit"
            className="text-muted-foreground hover:text-foreground shrink-0 p-1.5"
            disabled={search.isExecuting}
            aria-label="Search"
          >
            <Search className="size-4" />
          </button>
        </form>

        {search.isExecuting ? (
          <p className="text-muted-foreground text-sm">Searching…</p>
        ) : results.length > 0 ? (
          <ul className="space-y-2">
            {results.map((a) => (
              <li key={a.id}>
                <Link
                  href={`/kb/${a.id}`}
                  className="hover:bg-muted/60 block rounded-md border p-2"
                >
                  <p className="text-sm font-medium">{a.title}</p>
                  {a.excerpt && (
                    <p className="text-muted-foreground line-clamp-2 text-xs">
                      {a.excerpt}
                    </p>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        ) : searched ? (
          <p className="text-muted-foreground text-sm">
            No published article matches that.{" "}
            <Link href="/kb/new" className="underline">
              Write one
            </Link>
            .
          </p>
        ) : (
          <p className="text-muted-foreground text-sm">
            Look up a standing answer before typing one from scratch.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
