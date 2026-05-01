import {
  Briefcase,
  Building2,
  FileText,
  Receipt,
  StickyNote,
  Users,
} from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { globalSearch, type SearchHit } from "@/features/search/queries";

export const dynamic = "force-dynamic";

const ICONS = {
  contact: Users,
  company: Building2,
  deal: Briefcase,
  quote: FileText,
  invoice: Receipt,
  note: StickyNote,
} as const;

const TYPE_LABELS: Record<SearchHit["type"], string> = {
  contact: "Contact",
  company: "Company",
  deal: "Deal",
  quote: "Quote",
  invoice: "Invoice",
  note: "Note",
};

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const sp = await searchParams;
  const query = (sp.q ?? "").trim();
  const hits = query.length >= 2 ? await globalSearch(query, 80) : [];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Search"
        description={
          query
            ? `${hits.length} ${hits.length === 1 ? "result" : "results"} for "${query}"`
            : "Search across contacts, companies, deals, quotes, invoices, and notes."
        }
      />

      <form action="/search" method="GET">
        <Input
          type="search"
          name="q"
          defaultValue={query}
          placeholder="Type at least 2 characters and press Enter…"
          autoFocus
        />
      </form>

      {query.length >= 2 && hits.length === 0 ? (
        <p className="text-muted-foreground text-sm">No results.</p>
      ) : (
        <ul className="space-y-2">
          {hits.map((h) => {
            const Icon = ICONS[h.type];
            return (
              <li key={`${h.type}-${h.id}`}>
                <Link href={h.href}>
                  <Card className="hover:bg-accent/30 transition-colors">
                    <CardContent className="flex items-center gap-3 p-3 text-sm">
                      <Icon className="text-muted-foreground size-4 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{h.title}</p>
                        {h.subtitle && (
                          <p className="text-muted-foreground truncate text-xs">
                            {h.subtitle}
                          </p>
                        )}
                      </div>
                      <Badge variant="outline" className="text-[10px]">
                        {TYPE_LABELS[h.type]}
                      </Badge>
                    </CardContent>
                  </Card>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
