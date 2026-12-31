import assert from "node:assert/strict";
import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { after, before, test } from "node:test";
import { clash, hoursNeeded } from "../../lib/calendars";
import { planFile } from "../../lib/calendars/file";
import { parseCalendar } from "../../lib/calendars/parse";
import { homeQuestion } from "../../lib/assistant/home";
import type { PlanSession } from "../../lib/data/types";
import { addDays, toLocalIso } from "../../lib/date";
import { makeHome } from "./setup";

process.env.TZ = "America/New_York";
const wrap = (...events: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Test//EN", ...events, "END:VCALENDAR"].join("\r\n");
const ev = (uid: string, ...lines: string[]) => ["BEGIN:VEVENT", `UID:${uid}`, "DTSTAMP:20260101T000000Z", ...lines, "END:VEVENT"].join("\r\n");
// Google and Outlook both describe their zones like this. Outlook uses its own names.
const zone = (name: string) => `BEGIN:VTIMEZONE\r\nTZID:${name}\r\nBEGIN:STANDARD\r\nDTSTART:16010101T020000\r\nTZOFFSETFROM:-0700\r\nTZOFFSETTO:-0800\r\nRRULE:FREQ=YEARLY;BYDAY=1SU;BYMONTH=11\r\nEND:STANDARD\r\nBEGIN:DAYLIGHT\r\nDTSTART:16010101T020000\r\nTZOFFSETFROM:-0800\r\nTZOFFSETTO:-0700\r\nRRULE:FREQ=YEARLY;BYDAY=2SU;BYMONTH=3\r\nEND:DAYLIGHT\r\nEND:VTIMEZONE`;
const read = (from: string, to: string, ...events: string[]) => {
  const r = parseCalendar(wrap(...events), from, to)!;
  assert.equal(r.unread, 0);
  return r.events.map((e) => `${e.date} ${e.start == null ? "all day" : `${e.start}-${e.end}`} ${e.title}`);
};

test("times land on the right hour here, whatever zone they were written in", () => {
  assert.deepEqual(
    read("2026-12-01", "2026-12-31",
      zone("Pacific Standard Time"),
      ev("a", "DTSTART:20261230T230000Z", "DTEND:20261231T003000Z", "SUMMARY:In UTC"),
      ev("b", "DTSTART;TZID=Pacific Standard Time:20261229T090000", "DTEND;TZID=Pacific Standard Time:20261229T100000", "SUMMARY:Outlook name"),
      ev("c", "DTSTART;TZID=Europe/London:20261228T140000", "DTEND;TZID=Europe/London:20261228T150000", "SUMMARY:No description of the zone"),
      ev("d", "DTSTART:20261227T080000", "DURATION:PT45M", "SUMMARY:Floating\\, with a comma")),
    ["2026-12-27 8-8.75 Floating, with a comma", "2026-12-28 9-10 No description of the zone", "2026-12-29 12-13 Outlook name", "2026-12-30 18-19.5 In UTC"],
  );
});

test("all-day, overnight and nameless events", () => {
  assert.deepEqual(
    read("2026-12-01", "2026-12-31",
      ev("a", "DTSTART;VALUE=DATE:20261224", "DTEND;VALUE=DATE:20261226", "SUMMARY:Holiday"),
      ev("b", "DTSTART:20261210T220000", "DTEND:20261212T010000"),
      ev("c", "DTSTART:20261220T200000", "DTEND:20261221T000000", "SUMMARY:Until midnight"),
      ev("d", "DTSTART;VALUE=DATE:20261215", "SUMMARY:One day"),
      ev("e", "DTSTART:20261216T100000", "DTEND:20261216T110000", "STATUS:CANCELLED", "SUMMARY:Off")),
    ["2026-12-10 22-24 Busy", "2026-12-11 all day Busy", "2026-12-12 0-1 Busy", "2026-12-15 all day One day", "2026-12-20 20-24 Until midnight", "2026-12-24 all day Holiday", "2026-12-25 all day Holiday"],
  );
});

test("repeats: skipped days, moved ones, and the clock change", () => {
  assert.deepEqual(
    read("2027-03-01", "2027-03-31",
      ev("w", "DTSTART;TZID=America/New_York:20200106T180000", "DTEND;TZID=America/New_York:20200106T190000", "RRULE:FREQ=WEEKLY;BYDAY=MO", "EXDATE;TZID=America/New_York:20270308T180000", "SUMMARY:Class"),
      ev("w", "RECURRENCE-ID;TZID=America/New_York:20270315T180000", "DTSTART;TZID=America/New_York:20270316T070000", "DTEND;TZID=America/New_York:20270316T080000", "SUMMARY:Class, moved"),
      ev("lone", "RECURRENCE-ID:20270320T150000Z", "DTSTART:20270320T160000Z", "DTEND:20270320T170000Z", "SUMMARY:Invited once")),
    ["2027-03-01 18-19 Class", "2027-03-16 7-8 Class, moved", "2027-03-20 12-13 Invited once", "2027-03-22 18-19 Class", "2027-03-29 18-19 Class"],
  );
});

test("a long calendar is quick, and one broken event does not lose the rest", () => {
  const many = Array.from({ length: 400 }, (_, i) => ev(`m${i}`, "DTSTART:20150101T090000", "DTEND:20150101T091500", "RRULE:FREQ=DAILY", "SUMMARY:Stand-up"));
  const t = Date.now();
  const r = parseCalendar(wrap(...many.slice(0, 40), ev("bad", "SUMMARY:No start")), "2026-10-29", "2028-02-03")!;
  assert.equal(r.unread, 1);
  assert.equal(r.events.length, 40 * 463);
  assert.ok(Date.now() - t < 8000, `${Date.now() - t} ms`);
  assert.equal(parseCalendar("<!doctype html><p>Sign in", "2026-01-01", "2026-02-01"), null);
  assert.equal(parseCalendar("BEGIN:VCALENDAR\r\nBROKEN", "2026-01-01", "2026-02-01"), null);
});

const session = (o: Partial<PlanSession>): PlanSession => ({ id: 1, date: "2027-01-05", time: 18, type: "run", title: "Easy run", note: null, distanceM: 6000, durationS: null, targetHr: null, workoutId: null, planId: "p1", kind: "easy", exercises: null, ...o });

test("a warning only when the two really overlap", () => {
  const e = { date: "2027-01-05", start: 18.5, end: 19.5, title: "Dinner", free: false };
  assert.equal(clash([e], session({})), "Overlaps Dinner, 6:30 PM to 7:30 PM.");
  assert.equal(clash([e], session({ durationS: 1800 })), null);
  assert.equal(clash([e], session({ time: 19.5 })), null);
  assert.equal(clash([{ ...e, free: true }], session({})), null);
  assert.equal(clash([{ ...e, start: null, end: null }], session({})), null);
  assert.equal(clash([e], session({ time: null })), null);
  assert.equal(hoursNeeded({ type: "strength", distanceM: null, durationS: null }), 1);
});

test("the plan file reads back as written, and Dayline leaves its own entries out", () => {
  const file = planFile([
    session({ note: "Easy; keep talking, slowly\nThen stretch. ".padEnd(130, "é") }),
    session({ id: 2, date: "2027-07-06", time: null, title: "Full body A", type: "strength", distanceM: null, exercises: [{ name: "Squat", sets: 3, low: 8, high: 12 }] }),
  ], "km", Date.UTC(2026, 11, 30));
  for (const line of file.split("\r\n")) assert.ok(Buffer.byteLength(line) <= 75, line);
  assert.match(file, /DTSTART:20270105T230000Z\r\nDTEND:20270105T233900Z/);
  assert.deepEqual(parseCalendar(file, "2027-01-01", "2027-12-31")!.events, []);
  const other = parseCalendar(file.replaceAll("UID:dayline-", "UID:x-"), "2027-01-01", "2027-12-31")!.events;
  assert.deepEqual(other.map((e) => [e.date, e.start, e.end, e.title, e.free]), [["2027-01-05", 18, 18.65, "Easy run", false], ["2027-07-06", null, null, "Full body A", true]]);
});

// The commands, against a stand-in calendar.
let server: Server;
let base = "";
let answer = { status: 200, body: "" };
before(async () => {
  server = createServer((req, res) => {
    if (req.url === "/moved.ics") return void res.writeHead(302, { location: "/secret-link.ics" }).end();
    if (req.url === "/away.ics") return void res.writeHead(302, { location: "http://example.com/x.ics" }).end();
    res.writeHead(answer.status).end(answer.body);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
after(() => void server.close());

test("connect, sync, keep what was there when it fails, and never show the link", async () => {
  const home = makeHome();
  home.env.DAYLINE_TEST_CALENDAR = "1";
  const today = toLocalIso(Date.now()).slice(0, 10);
  const on = (n: number, title: string) => ev(title, `DTSTART;VALUE=DATE:${addDays(today, n).replaceAll("-", "")}`, `SUMMARY:${title}`);
  const titles = () => home.query<{ title: string }>("SELECT title FROM calendar_event ORDER BY date").map((r) => r.title);
  const outs: string[] = [];
  const run = async (...args: string[]) => {
    const r = await home.run(...args);
    outs.push(r.out);
    return r;
  };
  const connect = () => run("connect", "calendar", "--again", "--called=Work");

  answer = { status: 200, body: "<html>Sign in</html>" };
  home.copy(`${base}/secret-link.ics`);
  assert.match((await connect()).out, /opens a web page, not a calendar/);
  assert.equal(home.query("SELECT 1 FROM calendar").length, 0);
  home.copy(`${base}/away.ics`);
  assert.equal((await connect()).code, 1);
  home.copy("http://example.com/plain.ics");
  assert.match((await connect()).out, /should start with https/);

  answer = { status: 200, body: wrap(on(1, "Dentist"), on(2, "Party")) };
  home.copy(`${base}/moved.ics`);
  const ok = await connect();
  assert.equal(ok.code, 0, ok.out);
  assert.equal(home.clipboard(), "");
  assert.deepEqual(titles(), ["Dentist", "Party"]);
  home.copy(`${base}/moved.ics`);
  assert.match((await connect()).out, /already connected/);

  answer.body = wrap(on(2, "Party"));
  assert.equal((await run("sync")).code, 0);
  assert.deepEqual(titles(), ["Party"]);
  answer = { status: 404, body: "" };
  assert.equal((await run("sync")).code, 1);
  assert.deepEqual(titles(), ["Party"]);
  assert.match(home.query<{ message: string }>("SELECT message FROM calendar")[0]!.message, /link no longer works/);
  assert.match((await run("doctor")).out, /Your calendar Work: The link no longer works/);
  assert.doesNotMatch(outs.join("\n") + readFileSync(home.file("logs", "sync.log"), "utf8"), /secret-link|moved\.ics/);
});

test("your own events are never in what the assistant is sent", () => {
  assert.doesNotMatch(homeQuestion([session({})], "2027-01-01", "what is on?").text, /Dinner|Dentist/);
});
