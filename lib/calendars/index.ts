import type { PlanSession, WorkoutType } from "@/lib/data/types";
import { addDays, clock } from "@/lib/date";
import type { Db } from "@/lib/db/open";
import type { DayEvent } from "./parse";

export type { DayEvent };
export type Calendar = { id: string; name: string; last_success: string | null; message: string | null };
export const calendarOwner = (id: string) => `calendar:${id}` as const;
export const calendarSpan = (today: string) => [addDays(today, -62), addDays(today, 400)] as const;

/** Where each company keeps the link. The words are the ones on their own help pages. */
export const calendarHelp = [
  { name: "Google", url: "https://calendar.google.com", steps: "On a computer: Settings, choose your calendar, Integrate calendar, then copy the Secret address in iCal format." },
  { name: "Outlook", url: "https://outlook.live.com/calendar", steps: "Settings, Calendar, Shared calendars, Publish a calendar. Publish it, then copy the ICS link." },
  { name: "Apple", url: "https://www.icloud.com/calendar", steps: "Turn on Public Calendar for the calendar, then copy its link. Anyone who has that link can read the calendar." },
] as const;

export const readCalendars = (db: Db) => db.all<Calendar>("SELECT id, name, last_success, message FROM calendar ORDER BY added_at, id");

export const readEvents = (db: Db, from: string, to: string): DayEvent[] =>
  db
    .all<{ date: string; start: number | null; end: number | null; title: string; free: number }>("SELECT date, start, end, title, free FROM calendar_event WHERE date BETWEEN ? AND ? ORDER BY date, start, title", from, to)
    .map((e) => ({ ...e, free: e.free === 1 }));

/** Replaces what is stored for one calendar, so what was deleted there goes here too. */
export function storeEvents(db: Db, id: string, events: DayEvent[], at: string, message: string | null) {
  db.transaction(() => {
    db.run("DELETE FROM calendar_event WHERE calendar_id = ?", id);
    for (const e of events) db.run("INSERT INTO calendar_event (calendar_id, date, start, end, title, free) VALUES (?, ?, ?, ?, ?, ?)", id, e.date, e.start, e.end, e.title, e.free ? 1 : 0);
    db.run("UPDATE calendar SET last_success = ?, message = ? WHERE id = ?", at, message, id);
  });
}

export const eventTime = (e: DayEvent) => (e.start == null ? "All day" : e.end != null && e.end > e.start ? `${clock(e.start)} to ${clock(e.end)}` : clock(e.start));

/** How long to keep free for a session: its own length, or an easy pace over its distance, or an hour. */
export function hoursNeeded(s: { type: WorkoutType; distanceM: number | null; durationS: number | null }) {
  if (s.durationS) return s.durationS / 3600;
  const minutesPerKm = { run: 6.5, ride: 2.5, walk: 12, swim: 25, row: 5 }[s.type as string];
  return s.distanceM && minutesPerKm ? (s.distanceM / 1000) * (minutesPerKm / 60) : 1;
}

/** The first of your own events that is on at the same time as a session. */
export function clash(events: DayEvent[], s: Pick<PlanSession, "date" | "time" | "type" | "distanceM" | "durationS">): string | null {
  if (s.time == null) return null;
  const end = s.time + hoursNeeded(s);
  const hit = events.find((e) => e.date === s.date && !e.free && e.start != null && e.start < end && (e.end ?? e.start) > s.time!);
  return hit ? `Overlaps ${hit.title}, ${eventTime(hit)}.` : null;
}
