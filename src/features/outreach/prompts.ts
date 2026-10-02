import "server-only";
import type { Prospect } from "@/lib/db/schema";
import type { Analysis, Enrichment, Sector } from "./schemas";

// Everything the AI is told lives here, so tuning the tone of the mails
// means editing this file only.

export const SENDER = {
  name: "Kenjy Parent",
  firstName: "Kenjy",
  company: "Juke",
  website: "jukecoding.be",
};

export const OPT_OUT_LINE = "Liever geen mails meer van mij? Laat het gerust weten.";

export const SIGNATURE = `Met vriendelijke groeten,\n\n${SENDER.name}\n${SENDER.company}\n${SENDER.website}`;

// Not a template: what Juke can do for a sector, as material for the
// model to pick from. The mail itself is written fresh each time.
export const SECTOR_ANGLES: Record<Sector, { angle: string; salutation: "u" | "jullie" }> = {
  horeca: {
    salutation: "jullie",
    angle:
      "Kenjy werkte zelf jaren als operations manager in de horeca en weet hoeveel tijd reservaties, personeelsplanning en bestellingen kosten. Juke bouwt automatisaties die dat werk overnemen: online reserveren dat in de planning terechtkomt, bestellingen bij leveranciers, herinneringen naar gasten.",
  },
  vrije_beroepen: {
    salutation: "u",
    angle:
      "Juke helpt kantoren en praktijken terugkerend werk te automatiseren: afspraken laten inplannen, documenten opvragen bij klanten, herinneringen versturen, intake via een online formulier in plaats van PDF of telefoon. Kleine dingen die samen al snel uren per week kosten.",
  },
  bouw_installatie: {
    salutation: "jullie",
    angle:
      "Juke bouwt automatisaties voor bouw- en installatiebedrijven: aanvragen die vanzelf in één overzicht terechtkomen, offertes sneller opmaken, en planning die automatisch naar de ploeg gaat.",
  },
  retail: {
    salutation: "jullie",
    angle:
      "Juke helpt winkels met wat naast de toonbank tijd kost: voorraad en bestellingen opvolgen, klantvragen sneller beantwoorden, een eenvoudige online bestelling of reservatie die meteen in het systeem zit.",
  },
  zorg_welzijn: {
    salutation: "u",
    angle:
      "Juke helpt praktijken en zorgverleners met administratie rond afspraken: online inplannen, automatische herinneringen tegen no-shows, intakeformulieren die vooraf ingevuld worden.",
  },
  persoonlijke_diensten: {
    salutation: "jullie",
    angle:
      "Juke helpt kapsalons, schoonheidssalons en andere dienstverleners om minder tijd aan de telefoon en agenda te besteden: online boeken, automatische herinneringen, klanten die vanzelf terugkomen voor een volgende afspraak.",
  },
  andere: {
    salutation: "u",
    angle:
      "Juke automatiseert processen en bouwt AI-toepassingen voor kmo's: repetitief administratief werk, aanvragen en opvolging, communicatie met klanten.",
  },
};

/** The facts the analysis may use, trimmed to what matters. */
export function leadFacts(p: Prospect, e: Enrichment) {
  return {
    bedrijfsnaam: p.name,
    sector_bron: p.category,
    gemeente: p.city,
    website: e.website?.url ?? p.website,
    website_titel: e.website?.title,
    website_beschrijving: e.website?.description,
    copyright_jaar_website: e.website?.copyrightYear,
    tools_op_website: e.website?.tools,
    kbo: e.kbo && {
      rechtsvorm: e.kbo.legalForm,
      startdatum: e.kbo.startDate,
      activiteiten: e.kbo.nace.map((n) => `${n.code} ${n.description}`),
    },
    oprichting: p.foundedOn,
    google: e.google && {
      score: e.google.rating,
      aantal_reviews: e.google.reviewCount,
    },
    signalen: e.signals,
    vacatures: e.jobs,
    review_fragmenten: e.reviewSnippets,
    notities: p.notes,
    website_tekst: e.website?.text.slice(0, 8_000),
  };
}

export const ANALYSIS_SYSTEM = `Je bent een analist voor Juke, een Belgisch bedrijf dat processen automatiseert en AI-toepassingen bouwt voor kmo's.

Je krijgt verrijkte gegevens over één bedrijf. Bepaal welke concrete problemen Juke voor dit bedrijf kan oplossen.

Regels:
- Baseer je enkel op de gegeven gegevens. Verzin niets.
- Een signaal met waarde null is onbekend, niet "nee".
- Kies maximaal twee pijnpunten, het sterkste eerst.
- Elk pijnpunt verwijst naar een concreet signaal of feit uit de gegevens.
- Zijn er te weinig signalen, geef dan een lage score en zeg waarom.
- "summary": wat het bedrijf doet, in één of twee zinnen, zodat iemand die het bedrijf niet kent mee is.
- Het haakje ("hook") is één zin die het bedrijf direct aanspreekt over het sterkste signaal. Neutraal en feitelijk, nooit belerend.
- "openQuestions": maximaal drie dingen die je in een eerste gesprek best nagaat omdat de gegevens ze niet tonen.
- Schrijf in het Nederlands. Antwoord enkel met geldige JSON volgens het schema.

Score:
1 = niet contacteren (geen fit of te weinig info)
2 = twijfelachtig
3 = redelijke fit
4 = goede fit, duidelijk pijnpunt
5 = sterke fit, meerdere duidelijke pijnpunten

Schema:
{
  "sector": "kies uit: horeca, vrije_beroepen, bouw_installatie, retail, zorg_welzijn, persoonlijke_diensten, andere",
  "score": 1,
  "summary": "...",
  "painPoints": [
    {
      "signal": "welk signaal of feit uit de gegevens",
      "problem": "wat dat voor het bedrijf betekent",
      "solution": "wat Juke concreet kan bouwen",
      "benefit": "wat het oplevert, liefst in tijd of klanten"
    }
  ],
  "hook": "één zin",
  "scoreReason": "korte uitleg",
  "openQuestions": ["..."]
}`;

export function draftSystem(salutation: "u" | "jullie") {
  return `Je schrijft een eerste kennismakingsmail namens ${SENDER.name} van ${SENDER.company}. Het is een basis die ${SENDER.firstName} daarna zelf nog aanpast.

Je krijgt de analyse van het bedrijf, een korte beschrijving van wat ${SENDER.company} voor deze sector doet, en de naam van de contactpersoon (kan leeg zijn).

Opbouw:
1. Aanhef: "Beste" + de voornaam van de contactpersoon. Is er geen naam, dan "Beste team van" + de bedrijfsnaam.
2. Eén of twee zinnen gebaseerd op het haakje en het sterkste pijnpunt.
3. Wie ${SENDER.firstName} is en wat ${SENDER.company} concreet voor hen kan doen, in twee of drie zinnen. Haal dit uit de sectorbeschrijving en het pijnpunt, kopieer ze niet letterlijk.
4. Afsluiten met één vraag naar een kort gesprek van 15 minuten.

Regels:
- Zet de aanhef op een eigen regel en scheid de alinea's met een lege regel.
- Spreek het bedrijf aan met "${salutation}".
- Maximaal 120 woorden.
- Noem enkel feiten die in de analyse staan.
- Geen superlatieven, geen verkooppraat, geen uitroeptekens.
- Geen gedachtestreepjes of em-dashes. Gebruik punten en komma's.
- Niet beginnen met "Ik hoop dat deze mail u goed vindt" of iets gelijkaardigs.
- Geen handtekening en geen afmeldzin, die worden automatisch toegevoegd.
- Onderwerp: maximaal 6 woorden, concreet, geen clickbait.
- Antwoord enkel met geldige JSON: {"subject": "...", "body": "..."}`;
}

export function draftUser(opts: {
  companyName: string;
  analysis: Analysis;
  sector: Sector;
  contactName: string | null;
}) {
  return `Bedrijfsnaam: ${opts.companyName}

Analyse:
${JSON.stringify(opts.analysis, null, 2)}

Wat ${SENDER.company} voor deze sector doet:
${SECTOR_ANGLES[opts.sector].angle}

Contactpersoon: ${opts.contactName || "(geen naam)"}`;
}

export function followUpSystem(step: number) {
  return `Schrijf een korte opvolgmail namens ${SENDER.name} van ${SENDER.company} op een eerdere mail waarop geen antwoord kwam.${
    step >= 2 ? " Dit is de laatste opvolging; zeg dat je daarna niet meer zal mailen." : ""
  }

Regels:
- Begin met dezelfde aanhef als de eerste mail, op een eigen regel, gevolgd door een lege regel.
- Maximaal 60 woorden.
- Verwijs kort naar de vorige mail, zonder verwijt.
- Breng één nieuw, concreet voordeel aan uit de analyse dat nog niet in de eerste mail stond. Is er geen, vraag dan of iemand anders binnen het bedrijf hierover beslist.
- Gebruik dezelfde aanspreekvorm (u of jullie) als de eerste mail.
- Geen gedachtestreepjes of em-dashes. Geen uitroeptekens.
- Geen handtekening en geen afmeldzin, die worden automatisch toegevoegd.
- Antwoord enkel met geldige JSON: {"body": "..."}`;
}

export function followUpUser(analysis: Analysis, firstMail: string) {
  return `Analyse:
${JSON.stringify(analysis, null, 2)}

Eerste mail:
${firstMail}`;
}

/** House style the model sometimes forgets: no dashes, no exclamation marks. */
export function tidy(text: string) {
  return text
    // "Beste X, eerste zin" on one line: put the greeting on its own.
    .replace(/^(Beste [^,\n]{1,80},)[ \t]+(?=\S)/, "$1\n\n")
    .replace(/\s*[—–]\s*/g, ", ")
    .replace(/!/g, ".")
    .replace(/\.\./g, ".")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function withFooter(body: string) {
  return `${body.trim()}\n\n${OPT_OUT_LINE}\n\n${SIGNATURE}`;
}

/**
 * Sorts an incoming answer (phase 4). The prompt follows the spec document
 * word for word; without a booking link (phase 6) the proposed answer
 * suggests two concrete moments instead.
 */
export function classifySystem(today: string, bookingUrl: string | null = null) {
  return `Je beoordeelt een antwoord op een kennismakingsmail van Juke, een Belgisch bedrijf dat processen automatiseert en AI-toepassingen bouwt voor kmo's. Het antwoord kan in het Nederlands, Frans of Engels zijn.

Kies precies één categorie:
- interesse: wil een gesprek, offerte of meer info
- vraag: stelt een inhoudelijke vraag zonder duidelijk ja of nee
- later: nu niet, maar wel later (eventueel met een moment)
- doorverwezen: verwijst naar een andere persoon of afdeling
- niet_geinteresseerd: beleefd of duidelijk nee
- afmelden: wil geen mails meer ontvangen
- afwezig: automatische afwezigheidsmelding
- bounce: technische foutmelding, adres bestaat niet
- onduidelijk: past nergens goed in

Regels:
- Baseer je enkel op de tekst. Verzin niets.
- Een automatische afwezigheidsmelding is altijd "afwezig", ook al staat er een ander contactadres in.
- Bij twijfel tussen niet_geinteresseerd en afmelden: kies afmelden.
- Datums: zet om naar JJJJ-MM-DD. Vandaag is ${today}.
- Het voorgestelde antwoord vul je enkel in bij interesse en vraag. Kort, vriendelijk, in de taal van het antwoord, zonder gedachtestreepjes of em-dashes, ondertekend als Kenjy. ${
    bookingUrl
      ? `Verwijs bij interesse naar de boekingslink om zelf een moment te kiezen: ${bookingUrl}`
      : `Stel bij interesse twee concrete momenten voor (werkdagen na vandaag, voormiddag of namiddag) en schrijf die momenten voluit, bv. "dinsdag 6 oktober in de voormiddag", nooit als JJJJ-MM-DD.`
  }
- Antwoord enkel met geldige JSON.

Schema:
{
  "categorie": "interesse",
  "zekerheid": 0.0,
  "samenvatting": "één zin",
  "terugkeerdatum": null,
  "opnieuw_contacteren_op": null,
  "nieuwe_contactpersoon": { "naam": null, "email": null, "functie": null },
  "voorgesteld_antwoord": null
}`;
}

export function classifyUser(sentMail: string, incoming: string) {
  return `Oorspronkelijke mail:
${sentMail || "(onbekend)"}

Antwoord:
${incoming}`;
}
