import "server-only";
import { sql } from "drizzle-orm";
import { requireUser } from "@/lib/auth";
import { withRLS } from "@/lib/db";

// Postgres tsquery expects "&"-separated terms with `:*` for prefix
// matching. We split on whitespace, escape problem chars, and append the
// prefix wildcard to support live "type-ahead" feel.
function buildPrefixTsQuery(input: string): string | null {
  const tokens = input
    .toLowerCase()
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9_]+/g, ""))
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return null;
  return tokens.map((t) => `${t}:*`).join(" & ");
}

export type SearchHit = {
  type: "contact" | "company" | "deal" | "quote" | "invoice" | "note";
  id: string;
  title: string;
  subtitle: string | null;
  href: string;
  rank: number;
};

export async function globalSearch(
  rawQuery: string,
  limit = 30,
): Promise<SearchHit[]> {
  const tsq = buildPrefixTsQuery(rawQuery);
  if (!tsq) return [];

  const user = await requireUser();
  return withRLS(user.id, async (tx) => {
    const out: SearchHit[] = [];

    const contactRows = (await tx.execute(sql`
      SELECT id, first_name, last_name, email,
             ts_rank(search_tsv, to_tsquery('simple', ${tsq})) AS rank
      FROM contacts
      WHERE deleted_at IS NULL
        AND search_tsv @@ to_tsquery('simple', ${tsq})
      ORDER BY rank DESC
      LIMIT ${limit}
    `)) as unknown as {
      id: string;
      first_name: string;
      last_name: string | null;
      email: string | null;
      rank: number;
    }[];

    for (const r of contactRows) {
      const fullName =
        [r.first_name, r.last_name].filter(Boolean).join(" ") || "Contact";
      out.push({
        type: "contact",
        id: r.id,
        title: fullName,
        subtitle: r.email,
        href: `/contacts/${r.id}`,
        rank: Number(r.rank ?? 0),
      });
    }

    const companyRows = (await tx.execute(sql`
      SELECT id, name, vat_number,
             ts_rank(search_tsv, to_tsquery('simple', ${tsq})) AS rank
      FROM companies
      WHERE deleted_at IS NULL
        AND search_tsv @@ to_tsquery('simple', ${tsq})
      ORDER BY rank DESC
      LIMIT ${limit}
    `)) as unknown as {
      id: string;
      name: string;
      vat_number: string | null;
      rank: number;
    }[];

    for (const r of companyRows) {
      out.push({
        type: "company",
        id: r.id,
        title: r.name,
        subtitle: r.vat_number,
        href: `/companies/${r.id}`,
        rank: Number(r.rank ?? 0),
      });
    }

    const dealRows = (await tx.execute(sql`
      SELECT id, title, stage,
             ts_rank(search_tsv, to_tsquery('simple', ${tsq})) AS rank
      FROM deals
      WHERE deleted_at IS NULL
        AND search_tsv @@ to_tsquery('simple', ${tsq})
      ORDER BY rank DESC
      LIMIT ${limit}
    `)) as unknown as {
      id: string;
      title: string;
      stage: string;
      rank: number;
    }[];

    for (const r of dealRows) {
      out.push({
        type: "deal",
        id: r.id,
        title: r.title,
        subtitle: r.stage,
        href: `/deals/${r.id}`,
        rank: Number(r.rank ?? 0),
      });
    }

    const quoteRows = (await tx.execute(sql`
      SELECT id, number, title, status,
             ts_rank(search_tsv, to_tsquery('simple', ${tsq})) AS rank
      FROM quotes
      WHERE deleted_at IS NULL
        AND search_tsv @@ to_tsquery('simple', ${tsq})
      ORDER BY rank DESC
      LIMIT ${limit}
    `)) as unknown as {
      id: string;
      number: string;
      title: string | null;
      status: string;
      rank: number;
    }[];

    for (const r of quoteRows) {
      out.push({
        type: "quote",
        id: r.id,
        title: `${r.number}${r.title ? ` — ${r.title}` : ""}`,
        subtitle: r.status,
        href: `/quotes/${r.id}`,
        rank: Number(r.rank ?? 0),
      });
    }

    const invoiceRows = (await tx.execute(sql`
      SELECT id, number, title, status,
             ts_rank(search_tsv, to_tsquery('simple', ${tsq})) AS rank
      FROM invoices
      WHERE deleted_at IS NULL
        AND search_tsv @@ to_tsquery('simple', ${tsq})
      ORDER BY rank DESC
      LIMIT ${limit}
    `)) as unknown as {
      id: string;
      number: string;
      title: string | null;
      status: string;
      rank: number;
    }[];

    for (const r of invoiceRows) {
      out.push({
        type: "invoice",
        id: r.id,
        title: `${r.number}${r.title ? ` — ${r.title}` : ""}`,
        subtitle: r.status,
        href: `/invoices/${r.id}`,
        rank: Number(r.rank ?? 0),
      });
    }

    const noteRows = (await tx.execute(sql`
      SELECT id, content, contact_id, company_id, deal_id,
             ts_rank(search_tsv, to_tsquery('simple', ${tsq})) AS rank
      FROM notes
      WHERE search_tsv @@ to_tsquery('simple', ${tsq})
      ORDER BY rank DESC
      LIMIT ${limit}
    `)) as unknown as {
      id: string;
      content: string;
      contact_id: string | null;
      company_id: string | null;
      deal_id: string | null;
      rank: number;
    }[];

    for (const r of noteRows) {
      const href = r.contact_id
        ? `/contacts/${r.contact_id}`
        : r.company_id
          ? `/companies/${r.company_id}`
          : r.deal_id
            ? `/deals/${r.deal_id}`
            : "/";
      out.push({
        type: "note",
        id: r.id,
        title: r.content.slice(0, 80),
        subtitle: "Note",
        href,
        rank: Number(r.rank ?? 0),
      });
    }

    out.sort((a, b) => b.rank - a.rank);
    return out.slice(0, limit);
  });
}
