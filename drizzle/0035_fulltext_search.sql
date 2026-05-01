-- ============================================================================
-- 0035_fulltext_search.sql
-- Adds: generated tsvector columns + GIN indexes for global search.
-- Drizzle doesn't model GENERATED ALWAYS columns, so we add them via raw SQL.
-- ============================================================================

ALTER TABLE "contacts"
  ADD COLUMN "search_tsv" tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('simple',
      coalesce(first_name, '') || ' ' || coalesce(last_name, '')
    ), 'A') ||
    setweight(to_tsvector('simple', coalesce(email, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(phone, '')), 'C') ||
    setweight(to_tsvector('simple',
      coalesce(role, '') || ' ' || coalesce(title, '')
    ), 'D')
  ) STORED;

CREATE INDEX "contacts_search_tsv_idx"
  ON "contacts" USING GIN ("search_tsv");

ALTER TABLE "companies"
  ADD COLUMN "search_tsv" tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(website, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(industry, '')), 'C') ||
    setweight(to_tsvector('simple', coalesce(vat_number, '')), 'C') ||
    setweight(to_tsvector('simple', coalesce(notes, '')), 'D')
  ) STORED;

CREATE INDEX "companies_search_tsv_idx"
  ON "companies" USING GIN ("search_tsv");

ALTER TABLE "deals"
  ADD COLUMN "search_tsv" tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(close_reason, '')), 'C') ||
    setweight(to_tsvector('simple', coalesce(close_note, '')), 'D')
  ) STORED;

CREATE INDEX "deals_search_tsv_idx"
  ON "deals" USING GIN ("search_tsv");

ALTER TABLE "quotes"
  ADD COLUMN "search_tsv" tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(number, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(title, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(notes, '')), 'D')
  ) STORED;

CREATE INDEX "quotes_search_tsv_idx"
  ON "quotes" USING GIN ("search_tsv");

ALTER TABLE "invoices"
  ADD COLUMN "search_tsv" tsvector
  GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(number, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(title, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(notes, '')), 'D')
  ) STORED;

CREATE INDEX "invoices_search_tsv_idx"
  ON "invoices" USING GIN ("search_tsv");

ALTER TABLE "notes"
  ADD COLUMN "search_tsv" tsvector
  GENERATED ALWAYS AS (
    to_tsvector('simple', coalesce(content, ''))
  ) STORED;

CREATE INDEX "notes_search_tsv_idx"
  ON "notes" USING GIN ("search_tsv");
