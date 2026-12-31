import { randomUUID } from "node:crypto";
import { calendarOwner, calendarSpan, readCalendars, storeEvents } from "@/lib/calendars";
import { parseCalendar } from "@/lib/calendars/parse";
import { toLocalIso } from "@/lib/date";
import type { Db } from "@/lib/db/open";
import { request } from "./http";
import { readSecret, writeSecret } from "./secrets";

const MOST_BYTES = 30_000_000;
const GONE = "The link no longer works. Remove this calendar, copy a new link and connect it again.";

/** A copied link, ready to use, or a sentence about what is wrong with it. */
export function calendarUrl(text: string): URL | string {
  const url = URL.parse(text.trim().replace(/^webcals?:\/\//i, "https://"));
  if (!url) return "The clipboard does not hold a calendar link. Copy the link, then try again.";
  const test = process.env.DAYLINE_TEST_CALENDAR === "1" && url.protocol === "http:" && url.hostname === "127.0.0.1";
  return url.protocol === "https:" || test ? url : "The link should start with https:// or webcal://.";
}

/** Reads one calendar. Errors never include the link: whoever has it can read the calendar. */
async function fetchCalendar(link: string) {
  let url = calendarUrl(link);
  for (let hop = 0; hop < 6; hop++) {
    if (typeof url === "string") throw new Error("The calendar sent Dayline to an address it does not trust.");
    const res = await request(url.href, { redirect: "manual", headers: { accept: "text/calendar" } });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (next) {
      url = calendarUrl(new URL(next, url).href);
      continue;
    }
    if ([401, 403, 404, 410].includes(res.status)) throw new Error(GONE);
    if (!res.ok) throw new Error(`The calendar answered with an error (${res.status}).`);
    if (Number(res.headers.get("content-length") ?? 0) > MOST_BYTES) throw new Error("This calendar is too large to read.");
    const text = await res.text();
    if (text.length > MOST_BYTES) throw new Error("This calendar is too large to read.");
    const read = parseCalendar(text, ...calendarSpan(toLocalIso(Date.now()).slice(0, 10)));
    if (!read) throw new Error("That link opens a web page, not a calendar. In Google, copy the Secret address in iCal format. In Outlook, copy the ICS link.");
    return read;
  }
  throw new Error("The calendar link goes round in circles.");
}
const unreadNote = (n: number) => (n ? `${n === 1 ? "1 event" : `${n} events`} could not be read.` : null);

/** Tries the link first, and saves it only when it works. */
export async function connectCalendar(db: Db, name: string, link: string) {
  const url = calendarUrl(link);
  if (typeof url === "string") throw new Error(url);
  if (readCalendars(db).some((c) => readSecret<{ url: string }>(calendarOwner(c.id))?.url === url.href)) throw new Error("This calendar is already connected.");
  const { events, unread } = await fetchCalendar(url.href);
  const id = randomUUID().slice(0, 8);
  writeSecret(calendarOwner(id), { url: url.href });
  db.run("INSERT INTO calendar (id, name, added_at) VALUES (?, ?, ?)", id, name, toLocalIso(Date.now()));
  storeEvents(db, id, events, toLocalIso(Date.now()), unreadNote(unread));
  return events.length;
}

/** Brings every calendar up to date. One that fails keeps what it had, and says so. */
export async function syncCalendars(db: Db) {
  const lines: { ok: boolean; line: string }[] = [];
  for (const c of readCalendars(db)) {
    try {
      const link = readSecret<{ url: string }>(calendarOwner(c.id))?.url;
      if (!link) throw new Error(GONE);
      const { events, unread } = await fetchCalendar(link);
      storeEvents(db, c.id, events, toLocalIso(Date.now()), unreadNote(unread));
      lines.push({ ok: true, line: `Calendar ${c.name}: up to date.` });
    } catch (error) {
      const message = error instanceof Error ? error.message : "The calendar could not be read.";
      db.run("UPDATE calendar SET message = ? WHERE id = ?", message, c.id);
      lines.push({ ok: false, line: `Calendar ${c.name}: ${message}` });
    }
  }
  return lines;
}

export function removeCalendar(db: Db, id: string) {
  if (!readCalendars(db).some((c) => c.id === id)) return;
  db.run("DELETE FROM calendar WHERE id = ?", id);
  writeSecret(calendarOwner(id), null);
}
