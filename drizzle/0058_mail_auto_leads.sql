-- Opt-in per mailbox: unknown senders become leads during Outlook sync.
-- NULL = off; only mail received after this moment is considered.
-- Idempotent: the live database is kept in sync with drizzle-kit push.
ALTER TABLE "mail_accounts" ADD COLUMN IF NOT EXISTS "auto_create_leads_since" timestamp with time zone;
