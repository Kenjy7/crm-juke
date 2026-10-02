// The daily digest (phase 8), the pure parts: when it goes out and what
// the mail says. No server-only import, so the tests can load it.

import { brusselsParts, isWorkday } from "./calendar";
import { brusselsDateString } from "./task-rules";

/**
 * One digest per workday, in the 8 o'clock hour Brussels time. The cron
 * fires at 6:00 and 7:00 UTC so one of the two lands in that hour the
 * whole year round; `lastSentAt` keeps the other from sending twice.
 */
export function shouldSendDigest(now: Date, lastSentAt: Date | null): boolean {
  const p = brusselsParts(now);
  if (p.hour !== 8) return false;
  if (!isWorkday(p)) return false;
  return !lastSentAt || brusselsDateString(lastSentAt) !== brusselsDateString(now);
}

export type DigestData = {
  /** Drafts waiting for approval: first mails, follow-ups and replies. */
  toApprove: number;
  /** Answers that came in and still need your judgement. */
  toReview: number;
  /** Answers we couldn't place on a lead. */
  unmatched: number;
  /** Open tasks due today or overdue: "Call · Bakkerij Jan (overdue)". */
  tasksDue: string[];
  /** Yesterday's sequence mails that went out. */
  sentYesterday: number;
  /** Yesterday's real answers: "Bakkerij Jan: interesse". */
  answersYesterday: string[];
  /** Meetings booked yesterday: "Jan Peeters · vr 9 okt 11:00". */
  bookingsYesterday: string[];
  /** Approved mails waiting in the send queue. */
  queued: number;
  /** What the daily limit still allows today. */
  sendsLeftToday: number;
  /** The bounce ratio crossed 3%. */
  bounceWarning: boolean;
};

export function digestIsEmpty(d: DigestData): boolean {
  return (
    d.toApprove === 0 &&
    d.toReview === 0 &&
    d.unmatched === 0 &&
    d.tasksDue.length === 0 &&
    d.sentYesterday === 0 &&
    d.answersYesterday.length === 0 &&
    d.bookingsYesterday.length === 0 &&
    d.queued === 0 &&
    !d.bounceWarning
  );
}

const plural = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

/**
 * The digest as plain text, or null when there is nothing worth a mail.
 * Links point at the app; the base URL comes in without trailing slash.
 */
export function renderDigest(d: DigestData, appUrl: string, now = new Date()): { subject: string; text: string } | null {
  if (digestIsEmpty(d)) return null;

  const dayLabel = new Intl.DateTimeFormat("nl-BE", {
    timeZone: "Europe/Brussels",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);

  const parts: string[] = [];
  const attention: string[] = [];
  if (d.toApprove > 0) attention.push(`- ${plural(d.toApprove, "concept wacht", "concepten wachten")} op je goedkeuring: ${appUrl}/leads/outreach`);
  if (d.toReview > 0) attention.push(`- ${plural(d.toReview, "antwoord", "antwoorden")} nog te beoordelen: ${appUrl}/leads/outreach?tab=replied`);
  if (d.unmatched > 0) attention.push(`- ${plural(d.unmatched, "antwoord", "antwoorden")} niet gekoppeld: ${appUrl}/leads/outreach/unmatched`);
  if (attention.length > 0) parts.push(`TE DOEN\n${attention.join("\n")}`);

  if (d.tasksDue.length > 0) {
    parts.push(`TAKEN VANDAAG\n${d.tasksDue.map((t) => `- ${t}`).join("\n")}\n${appUrl}/leads/outreach/tasks`);
  }

  const yesterday: string[] = [];
  if (d.sentYesterday > 0) yesterday.push(`- ${plural(d.sentYesterday, "mail", "mails")} verstuurd`);
  for (const a of d.answersYesterday) yesterday.push(`- Antwoord van ${a}`);
  for (const b of d.bookingsYesterday) yesterday.push(`- Gesprek geboekt: ${b}`);
  if (yesterday.length > 0) parts.push(`GISTEREN\n${yesterday.join("\n")}`);

  const queue: string[] = [];
  if (d.queued > 0) queue.push(`- ${plural(d.queued, "mail staat", "mails staan")} klaar in de wachtrij`);
  queue.push(`- Vandaag ${d.sendsLeftToday > 0 ? `nog ruimte voor ${d.sendsLeftToday}` : "geen ruimte meer onder de daglimiet"}`);
  if (d.queued > 0 || d.sendsLeftToday === 0) parts.push(`WACHTRIJ\n${queue.join("\n")}`);

  if (d.bounceWarning) {
    parts.push(`LET OP\n- Meer dan 3% bounces: controleer de adressen voor je goedkeurt. ${appUrl}/leads/outreach/stats`);
  }

  const headline = [
    d.toApprove > 0 ? plural(d.toApprove, "concept", "concepten") : null,
    d.toReview > 0 ? plural(d.toReview, "antwoord", "antwoorden") : null,
    d.tasksDue.length > 0 ? plural(d.tasksDue.length, "taak", "taken") : null,
  ]
    .filter(Boolean)
    .join(", ");

  return {
    subject: `Outreach vandaag${headline ? `: ${headline}` : ""} (${dayLabel})`,
    text: `${parts.join("\n\n")}\n\n—\nDagoverzicht van je CRM, elke werkdag om 8u.`,
  };
}
