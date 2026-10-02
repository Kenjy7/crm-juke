import "server-only";
import { safeFetch } from "@/lib/ssrf";
import type { WebsiteInfo } from "./schemas";

// Reads a business's public website: the homepage plus, when linked, its
// contact and jobs page. Only what a visitor sees; no crawling beyond that.

const MAX_TEXT = 15_000;
const PAGE_TIMEOUT_MS = 8_000;
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (compatible; JukeCRM/1.0; +https://jukecoding.be)",
  Accept: "text/html,application/xhtml+xml",
  "Accept-Language": "nl-BE,nl;q=0.9,en;q=0.5",
};

// Booking, shop and chat tools whose names or script hosts show up in the
// page source. The name is what we report.
const BOOKING_TOOLS: [string, RegExp][] = [
  ["Calendly", /calendly\.com/],
  ["Salonized", /salonized/],
  ["Planity", /planity/],
  ["Zenchef", /zenchef/],
  ["Resengo", /resengo/],
  ["Treatwell", /treatwell/],
  ["Booksy", /booksy/],
  ["Formitable", /formitable/],
  ["TheFork", /thefork|lafourchette/],
  ["OpenTable", /opentable/],
  ["SimplyBook", /simplybook/],
  ["Setmore", /setmore/],
  ["Timify", /timify/],
  ["Acuity", /acuityscheduling/],
  ["Doctoranytime", /doctoranytime/],
  ["Mobminder", /mobminder/],
  ["Bookingkit", /bookingkit/],
];
const SHOP_TOOLS: [string, RegExp][] = [
  ["Shopify", /cdn\.shopify\.com|myshopify\.com/],
  ["WooCommerce", /woocommerce/],
  ["Lightspeed", /lightspeed|seoshop/],
  ["Magento", /magento/],
  ["Shopware", /shopware/],
  ["CCV Shop", /ccvshop/],
  ["PrestaShop", /prestashop/],
];
const CHAT_TOOLS: [string, RegExp][] = [
  ["Intercom", /widget\.intercom\.io|intercomcdn/],
  ["Tawk.to", /tawk\.to/],
  ["Crisp", /client\.crisp\.chat/],
  ["Tidio", /tidio/],
  ["LiveChat", /livechatinc\.com/],
  ["Zendesk", /zdassets\.com|zopim/],
  ["HubSpot chat", /js\.usemessages\.com|hs-scripts\.com/],
  ["Userlike", /userlike/],
  ["Trengo", /trengo/],
  ["Drift", /js\.driftt\.com/],
];
const CMS: [string, RegExp][] = [
  ["WordPress", /wp-content|wp-includes/],
  ["Wix", /wix\.com|wixstatic/],
  ["Squarespace", /squarespace/],
  ["Jimdo", /jimdo/],
  ["Webflow", /webflow/],
  ["Webnode", /webnode/],
  ["One.com", /one\.com/],
];

const BOOKING_WORDS =
  /boek nu|boek online|online boeken|reserveer online|online reserveren|reserveer nu|maak online een afspraak|afspraak online|book now|book online/;
const SHOP_WORDS = /winkelmand|winkelwagen|add-to-cart|add_to_cart|in mijn mandje|afrekenen/;
const PDF_FORM_WORDS = /formulier|aanvraag|inschrijving|bestelbon|form|aanmelding|intake/;
const REACHABILITY_WORDS =
  /niet bereikbaar|onbereikbaar|geen antwoord|neemt niet op|nooit op|lang wachten|lang gewacht|telefoon/;

export type PageScan = {
  html: string;
  lower: string;
  url: string;
};

function decodeEntities(s: string) {
  return s
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&euro;/g, "€")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)));
}

export function htmlToText(html: string) {
  return decodeEntities(
    html
      .replace(/<(script|style|noscript|svg|template)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr|\/section)[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function meta(html: string, name: string) {
  const re = new RegExp(
    `<meta[^>]+(?:name|property)=["']${name}["'][^>]*content=["']([^"']*)["']`,
    "i",
  );
  const alt = new RegExp(
    `<meta[^>]+content=["']([^"']*)["'][^>]*(?:name|property)=["']${name}["']`,
    "i",
  );
  const m = re.exec(html) ?? alt.exec(html);
  return m?.[1] ? decodeEntities(m[1]).trim() : null;
}

function links(html: string, base: string) {
  const out: { href: string; text: string }[] = [];
  const re = /<a\b[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (let m; (m = re.exec(html)); ) {
    try {
      out.push({
        href: new URL(decodeEntities(m[1]!), base).toString(),
        text: htmlToText(m[2]!).toLowerCase().slice(0, 80),
      });
    } catch {
      // Not a URL (javascript:, malformed): skip.
    }
  }
  return out;
}

const sameSite = (a: string, b: string) => {
  try {
    const host = (u: string) => new URL(u).hostname.replace(/^www\./, "");
    return host(a) === host(b);
  } catch {
    return false;
  }
};

async function fetchPage(url: string): Promise<{ status: number; html: string }> {
  const res = await safeFetch(
    url,
    { headers: HEADERS },
    { maxBytes: 3 * 1024 * 1024, timeoutMs: PAGE_TIMEOUT_MS, maxRedirects: 4 },
  );
  return { status: res.status, html: res.ok ? res.text : "" };
}

function normalizeUrl(raw: string) {
  const s = raw.trim();
  const withScheme = /^https?:\/\//i.test(s) ? s : `https://${s}`;
  try {
    // Sources sometimes store "https://Fred@site.be"; the site is what we want.
    const url = new URL(withScheme);
    url.username = "";
    url.password = "";
    return url.toString();
  } catch {
    return withScheme;
  }
}

/** Fetches the site and pulls out text, contact details and tool traces. */
export async function readWebsite(rawUrl: string): Promise<{
  info: WebsiteInfo;
  pages: PageScan[];
  jobsText: string | null;
}> {
  const url = normalizeUrl(rawUrl);
  const empty: WebsiteInfo = {
    url,
    ok: false,
    status: null,
    error: null,
    title: null,
    description: null,
    pagesRead: [],
    text: "",
    emails: [],
    phones: [],
    socials: {},
    tools: [],
    copyrightYear: null,
  };

  let home: { status: number; html: string };
  try {
    home = await fetchPage(url);
  } catch (e) {
    return {
      info: { ...empty, error: e instanceof Error ? e.message : "Could not load the website" },
      pages: [],
      jobsText: null,
    };
  }
  if (!home.html) {
    return {
      info: { ...empty, status: home.status, error: `Website answered ${home.status}` },
      pages: [],
      jobsText: null,
    };
  }

  // One contact page and one jobs page, when the homepage links to them.
  const homeLinks = links(home.html, url).filter((l) => sameSite(l.href, url));
  const pick = (re: RegExp) =>
    homeLinks.find((l) => re.test(l.href.toLowerCase()) || re.test(l.text))?.href;
  const contactUrl = pick(/contact|contacteer|bereikbaar/);
  const jobsUrl = pick(/vacature|jobs?\b|werken-bij|werken bij|careers?|solliciteer/);

  const extra = await Promise.all(
    [contactUrl, jobsUrl].map(async (u) => {
      if (!u || u === url) return null;
      try {
        const page = await fetchPage(u);
        return page.html ? { url: u, html: page.html } : null;
      } catch {
        return null;
      }
    }),
  );

  const pages: PageScan[] = [{ url, html: home.html, lower: home.html.toLowerCase() }];
  for (const p of extra) {
    if (p && !pages.some((x) => x.url === p.url)) {
      pages.push({ ...p, lower: p.html.toLowerCase() });
    }
  }
  const jobsPage = jobsUrl ? pages.find((p) => p.url === jobsUrl) : undefined;

  const allHtml = pages.map((p) => p.html).join("\n");
  const allLower = allHtml.toLowerCase();

  const emails = new Set<string>();
  for (const m of allHtml.matchAll(/mailto:([^"'?\s>]+)/gi)) {
    emails.add(decodeURIComponent(m[1]!).toLowerCase());
  }
  for (const m of htmlToText(allHtml).matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi)) {
    const e = m[0].toLowerCase();
    if (!/\.(png|jpe?g|gif|webp|svg)$/.test(e) && !e.includes("sentry")) emails.add(e);
  }

  const phones = new Set<string>();
  for (const m of allHtml.matchAll(/href=["']tel:([^"']+)["']/gi)) {
    phones.add(decodeURIComponent(m[1]!).replace(/\s+/g, " ").trim());
  }

  const socials: Record<string, string> = {};
  for (const l of links(allHtml, url)) {
    const h = l.href.toLowerCase();
    if (!socials.facebook && h.includes("facebook.com/") && !h.includes("sharer")) socials.facebook = l.href;
    if (!socials.instagram && h.includes("instagram.com/")) socials.instagram = l.href;
    if (!socials.linkedin && h.includes("linkedin.com/") && !h.includes("sharing")) socials.linkedin = l.href;
  }

  const tools = [...BOOKING_TOOLS, ...SHOP_TOOLS, ...CHAT_TOOLS, ...CMS]
    .filter(([, re]) => re.test(allLower))
    .map(([name]) => name);

  const years = [...allHtml.matchAll(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(20\d\d)/gi)].map(
    (m) => Number(m[1]),
  );

  const title = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(home.html)?.[1];
  const text = pages
    .map((p) => htmlToText(p.html))
    .join("\n\n")
    .slice(0, MAX_TEXT);

  return {
    info: {
      ...empty,
      ok: true,
      status: home.status,
      title: title ? decodeEntities(title).trim() : null,
      description: meta(home.html, "description") ?? meta(home.html, "og:description"),
      pagesRead: pages.map((p) => p.url),
      text,
      emails: [...emails].slice(0, 10),
      phones: [...phones].slice(0, 5),
      socials,
      tools,
      copyrightYear: years.length ? Math.max(...years) : null,
    },
    pages,
    jobsText: jobsPage ? htmlToText(jobsPage.html).slice(0, 6_000) : null,
  };
}

/** Signals readable from the website alone. */
export function websiteSignals(pages: PageScan[], info: WebsiteInfo) {
  const lower = pages.map((p) => p.lower).join("\n");
  const textLower = htmlToText(pages.map((p) => p.html).join("\n")).toLowerCase();

  const onlineBooking =
    BOOKING_TOOLS.some(([, re]) => re.test(lower)) || BOOKING_WORDS.test(textLower);

  // A <form> asking for an e-mail address, or an embedded form tool.
  const forms = lower.match(/<form\b[\s\S]*?<\/form>/g) ?? [];
  const contactForm =
    forms.some((f) => /type=["']email["']|name=["'][^"']*mail/.test(f)) ||
    /wpcf7|wpforms|gform_|typeform\.com|jotform|forms\.gle|docs\.google\.com\/forms|hsforms/.test(lower);

  const pdfForms = links(pages.map((p) => p.html).join("\n"), info.url).some(
    (l) => /\.pdf(\?|$)/i.test(l.href) && (PDF_FORM_WORDS.test(l.href.toLowerCase()) || PDF_FORM_WORDS.test(l.text)),
  );

  const webshop = SHOP_TOOLS.some(([, re]) => re.test(lower)) || SHOP_WORDS.test(lower);
  const chatbot = CHAT_TOOLS.some(([, re]) => re.test(lower));
  const mobileFriendly = /<meta[^>]+name=["']viewport["']/.test(lower);
  const hasPhone =
    info.phones.length > 0 || /(\+32|0)\s?\d{1,3}[\s./]?\d{2}[\s./]?\d{2}[\s./]?\d{2}/.test(textLower);

  return {
    onlineBooking,
    contactForm,
    pdfForms,
    webshop,
    chatbot,
    mobileFriendly,
    phoneOnly: hasPhone && !contactForm && !onlineBooking,
  };
}

/** Vacancy hints on the jobs page; returns matching lines as evidence. */
export function jobSignals(jobsText: string | null) {
  if (!jobsText) return { adminVacancy: null, digitalVacancy: null, jobs: [] as string[] };
  const lines = jobsText.split("\n").map((l) => l.trim()).filter((l) => l.length > 3 && l.length < 120);
  const admin = /administrat|planner|planning|onthaal|receptie|klantendienst|secretariaat|secretaresse|bediende|backoffice|office manager/i;
  const digital = /automatis|digitalis|\bai\b|artificial|data[- ]?analist|ict|it-/i;
  const jobs = lines.filter((l) => admin.test(l) || digital.test(l)).slice(0, 8);
  return {
    adminVacancy: lines.some((l) => admin.test(l)),
    digitalVacancy: lines.some((l) => digital.test(l)),
    jobs,
  };
}

export function reachabilitySnippets(reviews: { text: string }[]) {
  return reviews
    .map((r) => r.text)
    .filter((t) => REACHABILITY_WORDS.test(t.toLowerCase()))
    .map((t) => (t.length > 240 ? `${t.slice(0, 237)}...` : t))
    .slice(0, 3);
}
