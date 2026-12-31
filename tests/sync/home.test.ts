import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { doRequest, homeQuestion, homeSpan, undoRequest } from "../../lib/assistant/home";
import { readWeights } from "../../lib/data/body";
import { loadDataset } from "../../lib/data/dataset";
import { readPlan } from "../../lib/data/plan";
import { seedSample } from "../../lib/data/sample";
import { addDays } from "../../lib/date";
import { Db } from "../../lib/db/open";
import { readSettings } from "../../lib/settings";
import { dayItems } from "../../lib/views/calendar";

const TODAY = "2026-12-30";
function setup() {
  const db = new Db(join(mkdtempSync(join(tmpdir(), "dayline-home-")), "t.sqlite"));
  seedSample(db);
  const data = loadDataset(db, readSettings(db), TODAY);
  const plan = readPlan(db, ...homeSpan(TODAY), data.workouts);
  const none = { reply: "", add: [], move: [], find: [], open: null };
  return { db, data, plan, go: (a: object, units: "km" | "mi" = "km") => doRequest(db, data, readWeights(db, "2026-01-01", TODAY), plan, units, { ...none, ...a })!, count: () => db.get<{ n: number }>("SELECT count(*) AS n FROM plan_session")!.n };
}
const add = (o: object) => ({ title: "Yoga", type: "yoga", date: "2026-12-31", time: null, km: null, minutes: null, ...o });

test("adding from the box, and undoing it", () => {
  const { db, data, go, count } = setup();
  const before = count();
  const a = go({ add: [add({ time: "18:00", minutes: 60 }), add({ title: "Dinner with Sam", type: "event", date: "2027-01-01", time: "19:30" })], reply: "I added 99 things" });
  assert.deepEqual(a.lines.map((l) => l.text), ["Added Yoga, Thursday, December 31 at 6:00 PM (1h 00m).", "Added Dinner with Sam, Friday, January 1 at 7:30 PM."]);
  const day = readPlan(db, "2027-01-01", "2027-01-01", []);
  assert.equal(day.find((p) => p.title === "Dinner with Sam")!.kind, "event");
  // Once it has passed, a dinner is not a session you skipped.
  assert.equal(dayItems("2027-01-01", "2027-01-05", data.workouts, day, "km").find((i) => i.name === "Dinner with Sam")!.state, "done");
  undoRequest(db, a.undo!);
  assert.equal(count(), before);
});

test("moving keeps the time, and undo puts it back", () => {
  const { db, plan, go } = setup();
  const s = plan.find((p) => p.date > TODAY && p.time != null)!;
  const a = go({ move: [{ id: s.id, date: "2027-01-08", time: null }, { id: 999_999, date: "2027-01-08", time: null }] });
  assert.equal(a.lines.length, 1);
  const at = () => { const r = db.get<{ date: string; time: number }>("SELECT date, time FROM plan_session WHERE id = ?", s.id)!; return [r.date, r.time]; };
  assert.deepEqual(at(), ["2027-01-08", s.time]);
  undoRequest(db, a.undo!);
  assert.deepEqual(at(), [s.date, s.time]);
});

test("bad answers change nothing", () => {
  const { data, db, plan, go, count } = setup();
  const before = count();
  assert.match(go({ add: [add({ date: "2026-12-01" })] }).warn.join(), /in the past/);
  assert.match(go({ add: [add({ date: "2031-12-01" })] }).warn.join(), /too far ahead/);
  go({ add: [add({ title: " " }), add({ type: "<b>" }), add({ date: "tomorrow" }), null, 4], move: "x", find: [{ metric: "secrets", calc: "average", from: TODAY, to: TODAY }] });
  for (const junk of [null, "x", 3]) assert.equal(doRequest(db, data, [], plan, "km", junk), null);
  assert.equal(count(), before);
  const many = go({ add: Array.from({ length: 80 }, (_, i) => add({ date: addDays(TODAY, i) })) });
  assert.equal(count(), before + 60);
  assert.equal(many.lines.length, 1);
  assert.match(many.lines[0]!.text, /^Added 60 entries/);
});

test("figures come from the stored readings, and gaps are said", () => {
  const { data, go } = setup();
  const find = (metric: string, calc: string, from: string, to: string, units: "km" | "mi" = "km") => go({ find: [{ metric, calc, from, to }], reply: "It was 12 hours" }, units).lines.map((l) => l.text).join(" ");
  assert.equal(find("sleep", "average", TODAY, TODAY), "Sleep on Wednesday, December 30: 7h 24m.");
  assert.equal(find("hrv", "latest", "2026-12-20", "2027-02-01"), "HRV on Dec 30: 62 ms.");
  const runs = data.workouts.filter((w) => w.type === "run" && w.date >= "2026-12-01" && w.date <= TODAY);
  const km = runs.reduce((n, w) => n + w.distanceM!, 0) / 1000;
  assert.equal(find("run_distance", "total", "2026-12-01", "2026-12-31"), `Running, Dec 1 to Dec 31: ${km.toFixed(1)} km in total, over ${runs.length} runs.`);
  assert.match(find("run_pace", "lowest", "2026-12-01", TODAY), /^Fastest run, .*: \d:\d\d per km on Dec/);
  assert.match(find("weight", "latest", "2026-01-01", TODAY, "mi"), /lb\.$/);
  assert.match(find("steps", "highest", "2026-12-01", TODAY), /^Highest steps/);
  assert.equal(find("sleep", "average", "2020-01-01", "2020-01-07"), "There are no readings of your sleep for Jan 1 to Jan 7.");
  assert.equal(find("sleep", "average", "2027-01-10", "2027-01-12"), "There are no readings of your sleep for Jan 10 to Jan 12.");
  assert.match(find("planned", "count", "2027-01-05", "2027-01-05"), /Tuesday, January 5.*Easy run/);
});

test("no reading is ever sent", () => {
  const { plan } = setup();
  const q = homeQuestion(plan, TODAY, "how did I sleep?").text;
  assert.match(q, /Today: Wednesday, December 30, 2026-12-30/);
  assert.doesNotMatch(q, /bpm|7h 24|72\.5|targetHr|distanceM/);
});
