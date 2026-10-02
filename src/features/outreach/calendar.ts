// When outreach mail may go out: Monday to Friday, not on Belgian public
// holidays, between 8:30 and 17:00 Brussels time. Everything here works on
// the Brussels wall clock, whatever timezone the server runs in. No
// server-only import, so the tests can load it.

export const TIME_ZONE = "Europe/Brussels";
export const WINDOW_START_MINUTES = 8 * 60 + 30;
export const WINDOW_END_MINUTES = 17 * 60;

type Day = { year: number; month: number; day: number };

const partsFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric",
  hourCycle: "h23",
});

/** The Brussels wall clock at an instant. */
export function brusselsParts(at: Date) {
  const p = Object.fromEntries(
    partsFormatter.formatToParts(at).map((x) => [x.type, Number(x.value)]),
  ) as Record<string, number>;
  return {
    year: p.year!,
    month: p.month!,
    day: p.day!,
    hour: p.hour!,
    minute: p.minute!,
    second: p.second!,
  };
}

/** The instant a Brussels wall-clock time falls on. */
export function brusselsInstant(d: Day, minutes = 0) {
  const guess = Date.UTC(d.year, d.month - 1, d.day, 0, minutes);
  // Brussels is UTC+1 or +2; correct the guess by the offset at that moment.
  // Run twice so a guess on the other side of a DST switch settles.
  let at = guess;
  for (let i = 0; i < 2; i++) {
    const p = brusselsParts(new Date(at));
    const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    at += guess - wall;
  }
  return new Date(at);
}

function shift(d: Day, days: number): Day {
  const u = new Date(Date.UTC(d.year, d.month - 1, d.day + days));
  return { year: u.getUTCFullYear(), month: u.getUTCMonth() + 1, day: u.getUTCDate() };
}

const weekday = (d: Day) => new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay();

/** Easter Sunday (anonymous Gregorian algorithm). */
export function easterSunday(year: number): Day {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { year, month, day };
}

/** The ten legal public holidays in Belgium, as "M-D" keys. */
export function belgianHolidays(year: number) {
  const easter = easterSunday(year);
  const key = (d: Day) => `${d.month}-${d.day}`;
  return new Set([
    "1-1", // Nieuwjaar
    key(shift(easter, 1)), // Paasmaandag
    "5-1", // Dag van de Arbeid
    key(shift(easter, 39)), // O.L.H. Hemelvaart
    key(shift(easter, 50)), // Pinkstermaandag
    "7-21", // Nationale feestdag
    "8-15", // O.L.V. Hemelvaart
    "11-1", // Allerheiligen
    "11-11", // Wapenstilstand
    "12-25", // Kerstmis
  ]);
}

export function isWorkday(d: Day) {
  const wd = weekday(d);
  if (wd === 0 || wd === 6) return false;
  return !belgianHolidays(d.year).has(`${d.month}-${d.day}`);
}

/** True when a mail may go out right now. */
export function isSendTime(at: Date) {
  const p = brusselsParts(at);
  const minutes = p.hour * 60 + p.minute;
  return isWorkday(p) && minutes >= WINDOW_START_MINUTES && minutes < WINDOW_END_MINUTES;
}

/** `at` itself when it's inside the window, otherwise the next 8:30 on a workday. */
export function nextSendTime(at: Date) {
  if (isSendTime(at)) return at;
  const p = brusselsParts(at);
  let d: Day = p;
  if (!isWorkday(d) || p.hour * 60 + p.minute >= WINDOW_START_MINUTES) d = shift(d, 1);
  while (!isWorkday(d)) d = shift(d, 1);
  return brusselsInstant(d, WINDOW_START_MINUTES);
}

/** `days` workdays after `from`, at the same Brussels time of day. */
export function addWorkdays(from: Date, days: number) {
  const p = brusselsParts(from);
  let d: Day = p;
  let left = days;
  while (left > 0) {
    d = shift(d, 1);
    if (isWorkday(d)) left--;
  }
  return brusselsInstant(d, p.hour * 60 + p.minute);
}

/** Midnight of the Brussels day `at` falls on, for daily counts. */
export function startOfBrusselsDay(at: Date) {
  return brusselsInstant(brusselsParts(at), 0);
}
