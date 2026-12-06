# Juke CRM

Een volledige CRM voor kleine Belgische bedrijven: van een eerste lead tot een betaalde factuur, in één applicatie.

Ik bouwde deze CRM binnen Juke, het softwarebedrijf dat ik mee oprichtte, om de eigen verkoop en administratie te beheren. Het doel was één plek voor contacten, deals, offertes en facturen, met automatisatie en AI waar dat echt tijd bespaart.

De CRM is volledig open source onder de AGPL-licentie: gratis te gebruiken en zelf te hosten. Host hem zelf, of probeer eerst de online demo met een gedeeld demo-account.

<!-- Voeg hier een screenshot of GIF toe, bv. docs/screenshot.png -->

## Wat het doet

**Relaties en verkoop**
- Bedrijven en contacten met eigen velden, tags, notities, bijlagen en een volledige tijdlijn per klant
- Deals in meerdere pipelines, met een kanbanbord waarin je kaarten versleept
- Opgeslagen weergaven, bulkacties, ontdubbelen en import/export van data

**Offertes en facturatie**
- Offertes en facturen met lijnsjablonen, PDF-export en een publieke link voor de klant
- Terugkerende facturen en automatische betalingsherinneringen
- E-facturatie via Peppol (UBL), verplicht in België sinds 2026

**Leads en outreach**
- Prospects zoeken via Google Places en de KBO, met automatisch onderzoek en een score voor hoe "warm" een lead is
- Koude e-mailcampagnes met sequenties, bel- en LinkedIn-taken, statistieken en een dagelijkse samenvatting
- Leadformulieren voor je website en marketingsegmenten

**AI**
- Samenvatting van een klant of deal op basis van de volledige historiek
- E-mailconcepten op basis van eerdere mails met die klant
- Analyse van de warmste leads, zodat ze klaar zijn om te mailen

**Samenwerken en koppelingen**
- Workspaces met teamleden, uitnodigingen en rollen
- Mailbox koppelen (Microsoft 365), agenda's synchroniseren (iCal) en vergaderingen plannen
- Een REST API (`/api/v1`) met API-sleutels, plus uitgaande webhooks en automatisaties
- Kennisbank, tickets, tijdregistratie, meldingen en een prullenbak met herstel

## Stack

| Laag | Technologie |
|---|---|
| Framework | Next.js (App Router, server actions), React, TypeScript |
| Interface | Tailwind CSS, shadcn/ui, Recharts, dnd-kit |
| Database | Supabase Postgres met Drizzle ORM, 54 tabellen, Row Level Security op elke tabel |
| Auth | Supabase Auth, multi-tenant via workspaces |
| Validatie | Zod, react-hook-form, next-safe-action |
| AI | Anthropic Claude en OpenAI |
| E-mail | Resend en Microsoft Graph |
| Geplande taken | Netlify-functies (mailsync, herinneringen, outreach, opkuis, demo-reset) |
| Kwaliteit | Vitest (126 tests), ESLint, Sentry |

## Architectuur in het kort

- **Per feature georganiseerd.** Elke module in `src/features/` (bv. `deals`, `invoices`, `outreach`) bundelt haar eigen queries, server actions, schema's en componenten.
- **Beveiliging op twee niveaus.** Elke server action controleert eerst of de gebruiker lid is van de workspace. Daarna houden RLS-policies in Postgres de data per workspace gescheiden, als laatste vangnet.
- **Optionele integraties.** Alleen de database en Supabase zijn verplicht. Elke integratie (AI, mail, Peppol, leads) wordt pas actief als haar sleutel ingevuld is.

## Projectstructuur

```
src/app/          Routes en pagina's (App Router)
src/features/     Eén map per module: queries, actions, schema's, componenten
src/components/   Gedeelde UI-componenten (shadcn/ui)
src/lib/          Database, Supabase-client, AI-client, helpers
drizzle/          SQL-migraties, inclusief de RLS-policies
netlify/functions Geplande taken
scripts/          Database-onderhoud en een integratietest voor de klanthistoriek
```

## Aan de slag

Vereisten: Node 20+, pnpm en een (gratis) Supabase-project. In [docs/SETUP.md](docs/SETUP.md) staat de volledige handleiding, met een kant-en-klare prompt die je in een AI-assistent (Claude Code, Cursor, ...) plakt om alles automatisch op te zetten.

```bash
pnpm install
cp .env.example .env.local   # vul minstens de verplichte waarden in
pnpm db:migrate              # tabellen en RLS-policies aanmaken
pnpm dev
```

Open daarna [http://localhost:3000](http://localhost:3000).

Andere commando's:

```bash
pnpm test        # unit tests
pnpm typecheck   # TypeScript-controle
pnpm lint        # ESLint
```

## Demo

Er is een demomodus voor een publieke testomgeving: de loginpagina toont een vast demo-account, registreren en gevoelige instellingen staan uit, en de voorbeelddata wordt elke nacht teruggezet. Zie [docs/SETUP.md](docs/SETUP.md#een-publieke-demo-draaien).

## Feedback en bijdragen

Een bug gevonden of een idee? [Open een issue op GitHub](https://github.com/Kenjy7/crm-juke/issues/new). In de app zit dezelfde link onder het gebruikersmenu ("Give feedback on GitHub"). Pull requests zijn welkom.

## Status

Gebouwd in 2026 binnen Juke, nu open source. Gebouwd door [Kenjy Parent](https://github.com/Kenjy7).

## Licentie

GNU AGPL-3.0, zie [LICENSE](LICENSE). Je mag de CRM gratis gebruiken, aanpassen en zelf hosten. Bied je hem aan als dienst voor anderen (ook in aangepaste vorm), dan moet je de broncode van jouw versie ook openbaar maken onder dezelfde licentie. Voor een commerciële licentie zonder die voorwaarde: neem contact op via [GitHub](https://github.com/Kenjy7).
