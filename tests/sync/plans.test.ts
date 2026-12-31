import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { bmiOf, bandOf, bodyView, readWeights, saveHeight, saveWeight } from "../../lib/data/body";
import { loadDataset } from "../../lib/data/dataset";
import { readPlan } from "../../lib/data/plan";
import { addDays, daysBetween, weekday } from "../../lib/date";
import { Db } from "../../lib/db/open";
import { schema, upgrades } from "../../lib/db/schema";
import { musclesFor } from "../../lib/metrics/muscles";
import { byWeek, ease, makeDraft, parseAnswers, reasonsToEase, startingPoint } from "../../lib/plans";
import { applyChanges } from "../../lib/plans/change";
import { activePlan, draftFromPlan, endPlan, readDraft, useDraft, writeDraft } from "../../lib/plans/store";
import { aim } from "../../lib/plans/strength";
import type { Answers, Draft, Goal } from "../../lib/plans/types";
import { defaults, readSettings } from "../../lib/settings";

const TODAY = "2026-12-30"; // a Wednesday
const START = "2027-01-04";
const file = () => join(mkdtempSync(join(tmpdir(), "dayline-plan-")), "t.sqlite");
const fresh = () => new Db(file());
const base: Answers = { runs: true, goal: "half", raceDate: "2027-03-21", weeks: 8, runDays: [1, 3, 6], longDay: 6, weekM: 25_000, longM: 10_000, strength: true, strengthDays: [0, 4], kit: "gym", minutes: 45 };
const make = (change: Partial<Answers> = {}, db = fresh()) => makeDraft({ ...base, ...change }, loadDataset(db, defaults, TODAY), defaults);
const training = (d: Draft) => byWeek(d.sessions.filter((s) => s.kind !== "race"), d.start, d.end);

test("every mix of answers gives a plan that keeps the rules", () => {
  const dayMixes = [[6], [2, 6], [1, 3, 6], [0, 2, 4, 5], [0, 1, 3, 5, 6], [0, 1, 2, 3, 4, 5]];
  let count = 0;
  for (const goal of ["5k", "10k", "half", "marathon", "fitness"] as Goal[])
    for (const runDays of dayMixes)
      for (const weekM of [0, 6000, 14_000, 30_000, 60_000, 110_000])
        for (const raceDate of ["2027-01-31", "2027-02-20", "2027-03-21", "2027-06-13", "2028-03-01"]) {
          const longM = weekM * 0.4;
          const d = make({ goal, runDays, longDay: runDays.at(-1)!, weekM, longM, raceDate, strength: false });
          const about = JSON.stringify({ goal, runDays, weekM, raceDate });
          const weeks = training(d);
          count++;
          const race = d.sessions.filter((s) => s.kind === "race");
          assert.equal(race.length, goal === "fitness" ? 0 : 1, about);
          if (race[0]) {
            assert.equal(race[0].date, raceDate, about);
            assert.ok(!d.sessions.some((s) => s !== race[0] && s.date >= addDays(raceDate, -1)), `rest the day before the race, and nothing after: ${about}`);
            assert.ok(weeks.at(-1)!.runM <= Math.max(...weeks.map((w) => w.runM)) * 0.65 + 5000, `lighter in race week: ${about}`);
          }
          let best = Math.max(weekM, weeks[0]!.runM);
          assert.ok(weeks[0]!.runM <= Math.max(weekM * 1.1, 10_000), `starts near what is run now, not at ${weeks[0]!.runM}: ${about}`);
          for (const w of weeks) {
            assert.ok(w.runM <= best * 1.12 + 1500, `grew too fast, ${best} to ${w.runM}: ${about}`);
            best = Math.max(best, w.runM);
            const hard = w.sessions.filter((s) => s.kind === "tempo" || s.kind === "intervals" || s.kind === "long").map((s) => s.date).sort();
            hard.forEach((h, i) => i && assert.ok(daysBetween(hard[i - 1]!, h) >= 2, `hard days in a row: ${about}`));
          }
          for (const s of d.sessions) {
            assert.ok(s.date > TODAY && s.date >= d.start && s.date <= d.end, about);
            assert.ok(s.kind === "race" || runDays.includes(weekday(s.date)), about);
            assert.ok(s.distanceM! >= 1500 && Number.isFinite(s.distanceM), `${s.distanceM} ${about}`);
            if (s.kind !== "race") assert.ok(s.distanceM! <= 44_500, about);
            assert.equal(s.durationS, null, "no made-up time when there are no runs to read");
            assert.equal(s.targetHr, null);
          }
          assert.equal(new Set(d.sessions.map((s) => s.date)).size, d.sessions.length, about);
        }
  assert.equal(count, 900);
});

test("a half marathon plan builds, eases every fourth week, and says when time is short", () => {
  const d = make();
  assert.equal(d.start, START);
  assert.equal(d.end, "2027-03-21");
  const km = training(d).map((w) => w.runM / 1000);
  assert.equal(km.length, 11);
  assert.ok(km[3]! < km[2]! * 0.85, `week 4 is easier: ${km}`);
  assert.ok(km[10]! < km[8]! * 0.6, `race week is light: ${km}`);
  assert.deepEqual(d.warnings, []);
  assert.match(make({ raceDate: "2027-02-07", longM: 5000 }).warnings.join(), /not much time/);
  assert.match(make({ raceDate: "2027-11-07" }).warnings.join(), /starts on May 24/);
});

test("strength keeps legs away from hard runs, scales with time and equipment, and stops before a race", () => {
  const d = make({ strengthDays: [0, 1, 3, 5], runDays: [2, 6], longDay: 6 });
  const hard = new Set(d.sessions.filter((s) => s.kind === "long").map((s) => s.date));
  for (const s of d.sessions.filter((x) => x.title === "Lower body")) assert.ok(!hard.has(addDays(s.date, 1)), s.date);
  assert.ok(!d.sessions.some((s) => s.type === "strength" && daysBetween(s.date, "2027-03-21") < 4));
  for (const kit of ["gym", "dumbbells", "none"] as const)
    for (const [minutes, n] of [[30, 4], [45, 5], [60, 6]] as const)
      for (const days of [[0], [0, 3], [0, 2, 4], [0, 1, 3, 4]]) {
        const s = make({ runs: false, goal: "fitness", kit, minutes, strengthDays: days });
        assert.equal(s.sessions.length, days.length * 8);
        for (const x of s.sessions) {
          assert.equal(x.exercises!.length, n);
          assert.equal(new Set(x.exercises!.map((e) => e.name)).size, n);
          for (const e of x.exercises!) assert.ok(JSON.stringify(musclesFor("strength", 45, [{ exercise: e.name, sets: 1 }])) !== JSON.stringify(musclesFor("strength", 45, [])), `${e.name} shows on the muscle map`);
        }
      }
});

test("weights follow what was logged, and are never invented", () => {
  const squat = { name: "Back squat", sets: 3, low: 5, high: 8 };
  const at = (reps: number, weightKg: number | null, date = "2027-01-01") => aim(squat, { date, reps, weightKg }, "2027-01-04", "km");
  assert.deepEqual({ ...aim(squat, undefined, "2027-01-04", "km"), why: "" }, { reps: 5, weightKg: null, why: "" });
  assert.deepEqual({ ...at(6, 60), why: "" }, { reps: 7, weightKg: 60, why: "" });
  assert.deepEqual({ ...at(8, 60), why: "" }, { reps: 5, weightKg: 65, why: "" });
  assert.equal(aim({ ...squat, name: "Bench press" }, { date: "2027-01-01", reps: 8, weightKg: 60 }, "2027-01-04", "km").weightKg, 62.5);
  assert.equal(at(8, null).weightKg, null);
  assert.deepEqual({ ...at(8, 60, "2026-11-01"), why: "" }, { reps: 5, weightKg: 60, why: "" }, "no jump after a long break");
});

test("the form says what is wrong", () => {
  const read = (change: Record<string, string | string[]>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries({ runs: "on", strength: "on", goal: "10k", raceDate: "2027-03-21", weeks: "8", runDay: ["1", "6"], longDay: "6", week: "10", long: "5", strengthDay: ["0"], kit: "gym", minutes: "45", ...change })) for (const x of [v].flat()) f.append(k, x);
    return parseAnswers(f, TODAY, "mi");
  };
  const good = read({}) as Answers;
  assert.equal(Math.round(good.weekM), 16_093);
  assert.deepEqual(good.runDays, [1, 6]);
  for (const [change, says] of [
    [{ runs: "", strength: "" }, /Choose runs/], [{ week: "" }, /how far you run/], [{ longDay: "3" }, /long run/], [{ raceDate: "2027-01-10" }, /too soon/], [{ raceDate: "2026-12-30" }, /date of your race/],
    [{ strengthDay: ["0", "1", "2", "3", "4"] }, /1 to 4/], [{ runDay: ["0", "1", "2", "3", "4", "5", "6"] }, /one day a week/],
  ] as const) assert.match(read(change as Record<string, string>) as string, says);
});

test("a version 1 file is upgraded without losing anything", () => {
  const path = file();
  const raw = new DatabaseSync(path);
  // The file as version 1 made it: today's tables without what the upgrade adds.
  const v1 = schema
    .replace(/  plan_id TEXT,[^\n]*\n  kind TEXT,[^\n]*\n  exercises TEXT[^\n]*\n/, "")
    .replace("  workout_id TEXT,\n) STRICT", "  workout_id TEXT\n) STRICT").replace(/CREATE TABLE plan \([\s\S]*?STRICT;/, "").replace(/CREATE TABLE body[^\n]*\n/, "").replace(/CREATE TABLE calendar \([\s\S]*?calendar_event\(date\);/, "");
  assert.doesNotMatch(v1, /plan_id|exercises|TABLE body|TABLE plan \(|calendar/);
  raw.exec(`${v1} PRAGMA user_version = 1;`);
  raw.exec("INSERT INTO plan_session (date, type, title) VALUES ('2027-01-05', 'run', 'Mine')");
  raw.exec("INSERT INTO daily (date, source, steps) VALUES ('2026-12-29', 'garmin', 8000)");
  raw.close();
  const db = new Db(path);
  assert.equal(readPlan(db, TODAY, "2027-02-01", [])[0]!.title, "Mine");
  assert.equal(readPlan(db, TODAY, "2027-02-01", [])[0]!.planId, null);
  assert.equal(db.get<{ steps: number }>("SELECT steps FROM daily")!.steps, 8000);
  const shape = (d: Db) => d.all<{ name: string }>("SELECT m.name || '.' || p.name AS name FROM sqlite_master m, pragma_table_info(m.name) p WHERE m.type = 'table' ORDER BY 1").map((r) => r.name);
  assert.deepEqual(shape(db), shape(fresh()), "upgraded and new files have the same columns");
  assert.ok(Object.keys(upgrades).length > 0);
  new Db(path); // opening it again changes nothing
});

test("a plan goes on the Calendar once accepted, and what is done or added by hand stays", () => {
  const db = fresh();
  db.run("INSERT INTO plan_session (date, type, title) VALUES ('2027-01-05', 'swim', 'By hand')");
  const d = make({}, db);
  writeDraft(db, d);
  assert.deepEqual(readDraft(db), d);
  assert.equal(readPlan(db, START, d.end, []).length, 1, "a draft is not on the Calendar");
  useDraft(db, d, TODAY, false);
  assert.equal(readDraft(db), null);
  const all = () => readPlan(db, START, d.end, []);
  assert.equal(all().length, d.sessions.length + 1);
  assert.deepEqual([readSettings(db).goalName, readSettings(db).goalDate, readSettings(db).planWeeks], ["Half marathon", "2027-03-21", 11]);

  // Two weeks in, make it lighter: the past stays, next week shrinks, the rest is the same.
  const later = "2027-01-18";
  const plan = activePlan(db, later)!;
  const change = draftFromPlan(db, plan, later, []);
  const before = all();
  const lighter = ease(change.sessions, later, "km");
  const week = (list: { date: string; type: string; distanceM: number | null }[], from: string) => list.filter((s) => s.type === "run" && s.date >= from && s.date < addDays(from, 7)).reduce((n, s) => n + s.distanceM!, 0);
  assert.ok(week(lighter, later) < week(change.sessions, later) * 0.85);
  assert.ok(lighter.filter((s) => s.date < addDays(later, 7)).every((s) => s.kind !== "tempo" && s.kind !== "intervals"));
  assert.equal(week(lighter, addDays(later, 7)), week(change.sessions, addDays(later, 7)));
  useDraft(db, { ...change, sessions: lighter }, later, false);
  assert.equal(all().length, before.length);
  assert.deepEqual(all().filter((s) => s.date < later).map((s) => s.id), before.filter((s) => s.date < later).map((s) => s.id));
  assert.equal(activePlan(db, later)!.id, plan.id);

  // A new plan replaces only what is ahead of the old one.
  useDraft(db, make({ goal: "10k", strength: false }), later, true);
  assert.equal(readPlan(db, later, d.end, []).filter((s) => s.planId === plan.id).length, 0);
  endPlan(db, later, []);
  assert.equal(activePlan(db, later), null);
  assert.equal(readPlan(db, later, d.end, []).length, 0);
  assert.ok(readPlan(db, START, addDays(later, -1), []).length > 0, "the past stays");
});

test("an assistant’s changes are checked, and unsafe ones are refused", () => {
  const d = make({ strength: false });
  const long = d.sessions.find((s) => s.kind === "long")!;
  const easy = d.sessions.find((s) => s.kind === "easy")!;
  const race = d.sessions.at(-1)!;
  const none = { id: null, date: null, type: null, title: null, note: null, km: null, minutes: null, exercises: null };
  const go = (...changes: object[]) => applyChanges(d, { reply: " Done. ", changes: changes.map((c) => ({ ...none, ...c })) }, "km")!;
  assert.equal(go({ action: "remove", id: easy.id }).sessions.length, d.sessions.length - 1);
  assert.equal(go({ action: "move", id: easy.id, date: "2027-01-06" }).sessions.find((s) => s.date === "2027-01-06")!.distanceM, easy.distanceM);
  const tempo = d.sessions.find((s) => s.kind === "tempo")!;
  const calmed = go({ action: "edit", id: tempo.id, title: "Short easy run", km: 3 }).sessions.find((s) => s.date === tempo.date)!;
  assert.deepEqual([calmed.kind, calmed.targetHr, calmed.note], ["easy", null, null], "a tempo run made easy keeps nothing of the tempo");
  const added = go({ action: "add", date: "2027-01-06", type: "swim", title: "Pool", minutes: 30 });
  assert.equal(added.sessions.find((s) => s.type === "swim")!.durationS, 1800);
  assert.equal(added.reply, "Done.");
  for (const [change, says] of [
    [{ action: "edit", id: long.id, km: 60 }, /more than this plan allows/],
    [{ action: "move", id: easy.id, date: "2027-06-01" }, /outside the plan/],
    [{ action: "remove", id: race.id }, /Race day stays/],
  ] as const) {
    const r = go(change);
    assert.deepEqual(r.sessions, d.sessions);
    assert.match(r.refused.join(), says);
  }
  const many = go(...[0, 1, 2, 3, 4].map((i) => ({ action: "add", date: addDays(START, [0, 2, 4, 5, 6][i]!), type: "run", km: 12 })));
  assert.match(many.refused.join(), /week of Jan 4/, "a week cannot be filled up with extra runs");
  for (const junk of [null, "text", {}, { reply: "x" }, { reply: "x", changes: "no" }]) assert.equal(applyChanges(d, junk, "km"), null);
  const odd = applyChanges(d, { reply: 5, changes: [null, 7, { action: "drop table" }, { action: "edit", id: "nope" }, { action: "add", date: "soon", type: "run" }, { action: "add", date: START, type: "<b>" }] }, "km")!;
  assert.deepEqual(odd.sessions, d.sessions);
});

test("an easier week is offered only for a reason", () => {
  const db = fresh();
  const data = loadDataset(db, defaults, TODAY);
  assert.deepEqual(reasonsToEase(data, defaults, 1), []);
  assert.match(reasonsToEase(data, defaults, 2).join(), /2 planned sessions did not happen/);
  assert.deepEqual(startingPoint(data), { weekM: null, runs: 0, longM: null, pace: null, restingHr: null, maxHr: data.maxHr });
});

test("weight and BMI", () => {
  const db = fresh();
  const form = (o: Record<string, string>) => Object.entries(o).reduce((f, [k, v]) => (f.append(k, v), f), new FormData());
  assert.equal(bodyView([], null, TODAY, "km").bmi, null);
  assert.equal(saveWeight(db, form({ date: TODAY, weight: "154.3" }), TODAY, "mi"), null);
  assert.equal(saveHeight(db, form({ feet: "5", inches: "9" }), "mi"), null);
  assert.equal(readSettings(db).heightCm, 175.3);
  const [w] = readWeights(db, "2026-01-01", TODAY);
  assert.ok(Math.abs(w!.kg - 69.99) < 0.01);
  assert.equal(bodyView([w!], 175.3, TODAY, "mi").weight, "154.3 lb");
  assert.equal(bmiOf(70, 175).toFixed(1), "22.9");
  assert.deepEqual([18.4, 18.5, 24.9, 24.96, 25, 29.9, 30].map((b) => bandOf(b).name), ["Underweight", "Healthy range", "Healthy range", "Overweight", "Overweight", "Overweight", "Obesity"]);
  for (const bad of [{ date: TODAY, weight: "" }, { date: TODAY, weight: "5" }, { date: "2027-01-01", weight: "150" }, { date: "x", weight: "150" }]) assert.ok(saveWeight(db, form(bad), TODAY, "mi"));
  assert.ok(saveHeight(db, form({ height: "" }), "km"));
  assert.equal(readWeights(db, "2026-01-01", "2027-12-31").length, 1);
});
