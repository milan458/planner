// Reads a calendar in the iCal format (RFC 5545), which Google, Apple and Outlook all publish.
import ICAL from "ical.js";
import { addDays, hourOf, toLocalIso } from "@/lib/date";

/** One event on one day. `start` is null when it lasts all day. A free event never clashes with a workout. */
export type DayEvent = { date: string; start: number | null; end: number | null; title: string; free: boolean };
/** Marks what Dayline itself wrote, so its own file never comes back as somebody's meeting. */
export const OWN_UID = "dayline-";
const MOST_STEPS = 50_000;
const DAY = 86_400_000;

/** A clock time in a named place, as an instant. Used when the file names a place without describing it. */
function inPlace(t: ICAL.Time, place: string) {
  const asUtc = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  try {
    const format = new Intl.DateTimeFormat("en-US", { timeZone: place, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
    const shift = (ms: number) => {
      const p = Object.fromEntries(format.formatToParts(ms).map((x) => [x.type, Number(x.value)]));
      return Date.UTC(p.year!, p.month! - 1, p.day, p.hour, p.minute, p.second) - ms;
    };
    return asUtc - shift(asUtc - shift(asUtc));
  } catch {
    return t.toJSDate().getTime();
  }
}

/** Everything that touches the days from `from` to `to`, with repeats written out. Null when it is not a calendar. */
export function parseCalendar(text: string, from: string, to: string): { events: DayEvent[]; unread: number } | null {
  if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(text)) return null;
  let roots: ICAL.Component[];
  try {
    const parsed = ICAL.parse(text.replace(/^\uFEFF/, "")) as unknown[];
    // Several calendars in one file come back as a list of them.
    roots = (typeof parsed[0] === "string" ? [parsed] : parsed).map((p) => new ICAL.Component(p as never));
  } catch {
    return null;
  }
  ICAL.TimezoneService.reset();
  for (const root of roots) for (const zone of root.getAllSubcomponents("vtimezone")) ICAL.TimezoneService.register(zone);

  const all = roots.flatMap((r) => r.getAllSubcomponents("vevent"));
  const uid = (c: ICAL.Component) => String(c.getFirstPropertyValue("uid") ?? "");
  const changed = new Map<string, ICAL.Component[]>();
  const main: ICAL.Component[] = [];
  for (const c of all) {
    if (uid(c).startsWith(OWN_UID)) continue;
    if (c.hasProperty("recurrence-id")) changed.set(uid(c), [...(changed.get(uid(c)) ?? []), c]);
    else main.push(c);
  }
  // A single changed meeting can arrive without the series it belongs to.
  const known = new Set(main.map(uid));
  for (const [id, list] of changed) if (!known.has(id)) main.push(...list);

  const first = new Date(`${from}T00:00:00`).getTime();
  const last = new Date(`${addDays(to, 1)}T00:00:00`).getTime();
  const events: DayEvent[] = [];
  let unread = 0;

  const put = (c: ICAL.Component, start: ICAL.Time, end: ICAL.Time) => {
    if (String(c.getFirstPropertyValue("status") ?? "").toUpperCase() === "CANCELLED") return;
    const title = String(c.getFirstPropertyValue("summary") ?? "").replace(/\s+/g, " ").trim().slice(0, 120) || "Busy";
    const free = String(c.getFirstPropertyValue("transp") ?? "").toUpperCase() === "TRANSPARENT";
    if (start.isDate) {
      const day = (t: ICAL.Time) => new Date(Date.UTC(t.year, t.month - 1, t.day)).toISOString().slice(0, 10);
      // The end of an all-day event is the day after its last one.
      const stop = day(end) > day(start) ? day(end) : addDays(day(start), 1);
      for (let d = day(start) < from ? from : day(start); d < stop && d <= to; d = addDays(d, 1)) events.push({ date: d, start: null, end: null, title, free });
      return;
    }
    const ms = (t: ICAL.Time) => {
      const place = c.getFirstProperty("dtstart")?.getFirstParameter("tzid");
      return place && t.zone === ICAL.Timezone.localTimezone ? inPlace(t, place) : t.toJSDate().getTime();
    };
    const a = ms(start);
    const b = Math.max(a, ms(end));
    if (a >= last || b < first) return;
    const [s, e] = [toLocalIso(a), toLocalIso(b)];
    for (let d = s.slice(0, 10) < from ? from : s.slice(0, 10); d <= e.slice(0, 10) && d <= to; d = addDays(d, 1)) {
      const starts = d === s.slice(0, 10) ? hourOf(s) : 0;
      const ends = d === e.slice(0, 10) ? hourOf(e) : 24;
      // One that ends at midnight does not reach into the next day.
      if (ends === 0 && d !== s.slice(0, 10)) continue;
      events.push(starts === 0 && ends === 24 ? { date: d, start: null, end: null, title, free } : { date: d, start: starts, end: ends, title, free });
    }
  };

  for (const c of main) {
    try {
      const event = new ICAL.Event(c, { strictExceptions: true, exceptions: [] });
      if (!event.startDate) throw new Error("no start");
      if (!event.isRecurring()) {
        put(c, event.startDate, event.endDate);
        continue;
      }
      for (const x of changed.get(uid(c)) ?? []) event.relateException(x);
      const long = Math.max(0, event.duration.toSeconds() * 1000);
      const steps = event.iterator();
      for (let i = 0, next = steps.next(); next && i < MOST_STEPS; i++, next = steps.next()) {
        // A day of slack on both sides covers any time zone.
        const at = Date.UTC(next.year, next.month - 1, next.day, next.hour, next.minute);
        if (at > last + DAY) break;
        if (at + long < first - DAY && !(event.exceptions as unknown as Record<string, unknown>)[next.toString()]) continue;
        const o = event.getOccurrenceDetails(next);
        put(o.item.component, o.startDate, o.endDate);
      }
    } catch {
      unread++;
    }
  }
  events.sort((a, b) => a.date.localeCompare(b.date) || (a.start ?? -1) - (b.start ?? -1) || a.title.localeCompare(b.title));
  return { events, unread };
}
