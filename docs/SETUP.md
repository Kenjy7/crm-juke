# Zelf hosten

De CRM is open source en gratis te gebruiken. Je hebt alleen een (gratis) Supabase-project nodig. Er zijn twee manieren om het op te zetten: snel met een AI-assistent, of handmatig.

## Snel: laat een AI-assistent het opzetten

Open de map van deze repo in een coding agent die commando's kan uitvoeren (bijvoorbeeld Claude Code, Cursor of Codex) en plak de prompt hieronder. De agent stelt je de vragen die nodig zijn en doet de rest.

```text
You are setting up a self-hosted copy of this CRM (Next.js + Supabase + Drizzle)
in the current folder. Work step by step, run the commands yourself and stop to
ask me only when you need a value only I can give (keys, URLs, passwords).
Never print secret values back to me and never commit .env.local.

1. Check the tools: Node 20 or newer and pnpm. Install pnpm with
   `npm i -g pnpm` if it is missing. Run `pnpm install`.
2. Supabase project. Ask me whether I already have one. If not, tell me to
   create a free project at https://supabase.com/dashboard and wait until I
   have it. Then ask me for:
   - Project URL and the publishable (anon) key: Project Settings > API
   - The secret (service role) key: Project Settings > API
   - The database password I chose when creating the project
   - The connection strings: Project Settings > Database > Connection string.
     DATABASE_URL must be the pooler URL on port 6543 with ?pgbouncer=true.
     DIRECT_URL must be the direct connection on port 5432 (used for
     migrations).
3. Copy .env.example to .env.local and fill in DATABASE_URL, DIRECT_URL,
   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
   SUPABASE_SECRET_KEY and NEXT_PUBLIC_APP_URL (http://localhost:3000 for
   local use). Generate CRON_SECRET with `openssl rand -hex 32` and
   MAIL_TOKEN_KEY with `openssl rand -base64 32` (it must be base64). Leave every other optional key empty unless I say
   I want that integration; each integration switches itself on once its key
   is set. Leave the NEXT_PUBLIC_DEMO_* variables empty.
4. Run `pnpm db:migrate`. This creates all tables, functions and Row Level
   Security policies. If it fails because objects already exist (a database
   built earlier with `drizzle-kit push`), run
   `npx tsx -r ./scripts/script-env.cjs scripts/baseline-migrations.ts`
   and then `pnpm db:migrate` again.
5. Tell me to do these steps in the Supabase dashboard and wait for my "done":
   - Authentication > URL Configuration: set Site URL to NEXT_PUBLIC_APP_URL
     and add NEXT_PUBLIC_APP_URL/auth/callback and
     NEXT_PUBLIC_APP_URL/auth/confirm to the redirect URLs.
   - Storage: create a private bucket named "attachments" (needed for file
     uploads).
   - Optional for local testing: Authentication > Providers > Email, turn off
     "Confirm email" so new accounts can sign in right away.
6. Run `pnpm typecheck` and `pnpm test`. Fix nothing in the app code; if a
   check fails, show me the error.
7. Start `pnpm dev`, tell me to open http://localhost:3000/signup and create
   the first account. The first account gets its own workspace with a default
   sales pipeline.
8. Finish with a short summary: what is configured, which optional
   integrations are still off, and how to deploy (see docs/SETUP.md, section
   "Online zetten").
```

## Handmatig

1. **Vereisten.** Node 20 of nieuwer, pnpm en een Supabase-project.
2. **Installeren.**
   ```bash
   pnpm install
   cp .env.example .env.local
   ```
3. **Verplichte waarden in `.env.local`.**
   | Variabele | Waar vind je het |
   |---|---|
   | `DATABASE_URL` | Supabase > Project Settings > Database, pooler-URL op poort 6543 met `?pgbouncer=true` |
   | `DIRECT_URL` | Zelfde plek, directe verbinding op poort 5432 (voor migraties) |
   | `NEXT_PUBLIC_SUPABASE_URL` | Project Settings > API |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Project Settings > API |
   | `SUPABASE_SECRET_KEY` | Project Settings > API (geheim, nooit in de browser) |
   | `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` lokaal, je eigen domein online |
4. **Database opzetten.**
   ```bash
   pnpm db:migrate
   ```
   Dit maakt alle tabellen, functies en RLS-policies aan.
5. **Supabase-dashboard.**
   - Authentication > URL Configuration: Site URL = je app-URL, en voeg `<app-url>/auth/callback` en `<app-url>/auth/confirm` toe als redirect-URL.
   - Storage: maak een private bucket `attachments` aan.
6. **Starten.**
   ```bash
   pnpm dev
   ```
   Maak via `/signup` je eerste account aan.

## Optionele integraties

Alles hieronder blijft uit tot je de sleutel invult in `.env.local`:

| Functie | Variabelen |
|---|---|
| AI-samenvattingen en e-mailconcepten | `ANTHROPIC_API_KEY` of `OPENAI_API_KEY` |
| Transactionele mail en campagnes | `RESEND_API_KEY`, `EMAIL_FROM` |
| Mailbox koppelen (Microsoft 365) | `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT_ID`, `MAIL_TOKEN_KEY` |
| Prospects zoeken | `GOOGLE_PLACES_API_KEY`, `CBEAPI_KEY`, `APOLLO_API_KEY` |
| Peppol e-facturatie | `STORECOVE_API_TOKEN`, `STORECOVE_API_BASE` |
| Geplande taken | `CRON_SECRET` |
| Foutopvolging | `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN` |

AI-kosten gaan altijd naar je eigen API-sleutel. Zonder sleutel zijn de AI-knoppen gewoon uitgeschakeld.

## Online zetten

De repo is klaar voor Netlify: koppel de repo, zet dezelfde variabelen uit `.env.local` in de site-instellingen (met `NEXT_PUBLIC_APP_URL` op je echte domein) en deploy. De geplande taken in `netlify/functions/` draaien vanzelf zodra `CRON_SECRET` gezet is. Pas daarna de Site URL en redirect-URL's in Supabase aan naar het echte domein.

## Een publieke demo draaien

Zo werkt de online demo van dit project. Gebruik hiervoor altijd een **apart** Supabase-project, nooit een database met echte klantdata.

1. Zet in de site-instellingen:
   ```
   NEXT_PUBLIC_DEMO_MODE=true
   NEXT_PUBLIC_DEMO_EMAIL=demo@jouwdomein.be
   NEXT_PUBLIC_DEMO_PASSWORD=een-wachtwoord-dat-iedereen-mag-zien
   CRON_SECRET=...
   ```
2. Vul de demo één keer met voorbeelddata:
   ```bash
   pnpm db:seed-demo
   ```
3. Elke nacht om 3:00 UTC zet `netlify/functions/cron-demo-reset.mts` de demo terug naar de voorbeelddata.

In demomodus staan registreren, uitnodigen, wachtwoord of e-mail wijzigen, API-sleutels, webhooks, agenda's en mailsync uit, en toont de loginpagina de demogegevens met een knop om meteen in te loggen.
