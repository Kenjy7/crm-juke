import "server-only";
import { async as ical, type CalendarComponent } from "node-ical";
import { safeFetch, UnsafeUrlError } from "@/lib/ssrf";

const FETCH_TIMEOUT_MS = 8_000;

export type ExternalEvent = {
  uid: string;
  title: string;
  start: Date;
  end: Date;
  allDay: boolean;
  location: string | null;
  description: string | null;
};

export type FetchResult =
  | { ok: true; events: ExternalEvent[] }
  | { ok: false; error: string };

function isPrivate(component: CalendarComponent): boolean {
  // node-ical surfaces the CLASS property as "class".
  const cls = (component as { class?: string }).class;
  return cls === "PRIVATE" || cls === "CONFIDENTIAL";
}

function asDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return value;
  if (typeof value === "string") {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function eventFromComponent(
  c: CalendarComponent,
  override?: { start?: Date; end?: Date },
): ExternalEvent | null {
  if (c.type !== "VEVENT") return null;
  const start = override?.start ?? asDate((c as { start?: unknown }).start);
  const end = override?.end ?? asDate((c as { end?: unknown }).end);
  if (!start) return null;
  // For events without an end, default to a 30-minute slot.
  const resolvedEnd = end ?? new Date(start.getTime() + 30 * 60_000);
  // node-ical exposes "datetype: date" on all-day events.
  const datetype = (c as { datetype?: string }).datetype;
  const allDay = datetype === "date";
  return {
    uid:
      (c as { uid?: string }).uid ??
      `${start.toISOString()}-${(c as { summary?: string }).summary ?? ""}`,
    title:
      (c as { summary?: string }).summary?.toString() ?? "(no title)",
    start,
    end: resolvedEnd,
    allDay,
    location:
      (c as { location?: string }).location?.toString().trim() || null,
    description:
      (c as { description?: string }).description?.toString().trim() || null,
  };
}

/**
 * Expand recurring events in [from, to] using node-ical's RRULE machinery,
 * then return the merged list of one-off + recurring instances.
 */
function expandEvents(
  components: Record<string, CalendarComponent | undefined>,
  from: Date,
  to: Date,
): ExternalEvent[] {
  const out: ExternalEvent[] = [];

  for (const c of Object.values(components)) {
    if (!c || c.type !== "VEVENT") continue;
    if (isPrivate(c)) continue;

    const rrule = (c as { rrule?: { between: (a: Date, b: Date, inc: boolean) => Date[] } }).rrule;
    if (rrule && typeof rrule.between === "function") {
      const dates = rrule.between(from, to, true);
      const baseStart = asDate((c as { start?: unknown }).start);
      const baseEnd = asDate((c as { end?: unknown }).end);
      const durationMs =
        baseStart && baseEnd ? baseEnd.getTime() - baseStart.getTime() : 30 * 60_000;
      const recurrences = (
        c as { recurrences?: Record<string, CalendarComponent> }
      ).recurrences;
      const exdates = (
        c as { exdate?: Record<string, Date> }
      ).exdate;

      for (const d of dates) {
        const key = d.toISOString().slice(0, 10);
        if (exdates && exdates[key]) continue;
        const overridden = recurrences?.[key];
        if (overridden) {
          const ev = eventFromComponent(overridden);
          if (ev) out.push(ev);
          continue;
        }
        const start = new Date(d.getTime());
        const end = new Date(d.getTime() + durationMs);
        const ev = eventFromComponent(c, { start, end });
        if (ev) out.push(ev);
      }
      continue;
    }

    const ev = eventFromComponent(c);
    if (!ev) continue;
    if (ev.end < from || ev.start > to) continue;
    out.push(ev);
  }

  return out.sort((a, b) => a.start.getTime() - b.start.getTime());
}

export async function fetchAndParseIcs(
  url: string,
  opts: { from: Date; to: Date },
): Promise<FetchResult> {
  let trimmed = url.trim();
  // Google sometimes hands out webcal:// URLs — swap to https.
  if (trimmed.startsWith("webcal://")) {
    trimmed = "https://" + trimmed.slice("webcal://".length);
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return { ok: false, error: "URL must start with https://" };
  }

  try {
    const res = await safeFetch(
      trimmed,
      { headers: { Accept: "text/calendar" }, cache: "no-store" },
      { timeoutMs: FETCH_TIMEOUT_MS, maxBytes: 10 * 1024 * 1024 },
    );

    if (!res.ok) {
      return { ok: false, error: `Calendar service returned ${res.status}` };
    }

    const text = res.text;
    const parsed = await ical.parseICS(text);
    const events = expandEvents(parsed, opts.from, opts.to);
    return { ok: true, events };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      return { ok: false, error: "Calendar service timed out" };
    }
    if (err instanceof UnsafeUrlError) {
      return { ok: false, error: err.message };
    }
    // Don't echo low-level network errors (they reveal internal topology).
    return { ok: false, error: "Failed to fetch calendar" };
  }
}
