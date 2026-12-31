import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { loadDataset } from "../../lib/data/dataset";
import { addDays, dateRange } from "../../lib/date";
import { Db } from "../../lib/db/open";
import { defaults } from "../../lib/settings";
import { sleepView } from "../../lib/views/sleep";
import { trendsView } from "../../lib/views/trends";

const TODAY = "2026-12-30";
type Night = { asleep: number; bed?: string; wake?: string; stages?: boolean };
function make(days: number, day: (back: number) => { hrv?: number; steps?: number; night?: Night } | null) {
  const db = new Db(join(mkdtempSync(join(tmpdir(), "dayline-view-")), "t.sqlite"));
  for (const date of dateRange(addDays(TODAY, 1 - days), TODAY)) {
    const back = dateRange(date, TODAY).length - 1;
    const d = day(back);
    if (!d) continue;
    db.upsert("daily", ["date", "source"], { date, source: "garmin", hrv: d.hrv ?? null, steps: d.steps ?? null });
    if (d.night) {
      const { asleep, bed = "23:00", wake = "07:00", stages = true } = d.night;
      db.upsert("sleep", ["date", "source"], {
        date, source: "garmin", start: `${bed > "12" ? addDays(date, -1) : date}T${bed}:00-05:00`, end: `${date}T${wake}:00-05:00`,
        deep: stages ? 60 : null, rem: stages ? 90 : null, light: stages ? asleep - 150 : null, awake: stages ? 20 : null, asleep,
      });
    }
  }
  return loadDataset(db, defaults, TODAY);
}
const trend = (d: ReturnType<typeof make>, range: "1m" | "3m" | "12m", key: string) => trendsView(d, TODAY, range).trends.find((t) => t.key === key)!;

test("trends compare with the same length of time before", () => {
  const d = make(60, (back) => ({ hrv: back < 30 ? 62 : 59 }));
  assert.equal(trend(d, "1m", "hrv").value, "62");
  assert.equal(trend(d, "1m", "hrv").note, "3 ms above the month before");
  assert.equal(trend(d, "3m", "hrv").note, null, "no comparison without enough of the earlier time");
});

test("trends leave gaps as gaps, and say nothing from a few readings", () => {
  const gap = trend(make(30, (back) => (back >= 10 && back < 15 ? null : { hrv: 60 })), "1m", "hrv");
  assert.equal(gap.value, "60");
  assert.equal(gap.line.filter((v) => v == null).length, 5);
  assert.equal(trend(make(4, () => ({ hrv: 60 })), "1m", "hrv").value, null);
});

test("today’s unfinished steps do not drag the average down", () => {
  assert.equal(trend(make(30, (back) => ({ steps: back ? 8000 : 300 })), "1m", "steps").value, "8,000");
});

test("12 months is one point a week", () => {
  const t = trend(make(364, (back) => ({ hrv: back < 28 ? 70 : 60 })), "12m", "hrv");
  assert.equal(t.line.length, 52);
  assert.deepEqual([t.line[0], t.line.at(-1)], [60, 70]);
  assert.equal(t.note, "Last 4 weeks: 70");
});

test("sleep: the week counts only recorded nights", () => {
  const v = sleepView(make(30, (back) => (back === 2 ? null : { night: { asleep: 450 } })), TODAY, 480, undefined);
  assert.deepEqual([v.week.recorded, v.week.short, v.week.average], [6, 180, "7h 30m"]);
});

test("sleep: bedtimes either side of midnight average to midnight, not noon", () => {
  const v = sleepView(make(14, (back) => ({ night: { asleep: 420, bed: back % 2 ? "23:30" : "00:30" } })), TODAY, 480, undefined);
  assert.equal(v.rhythm!.bed, "12:00 AM");
  assert.equal(v.rhythm!.bedVaries, 31);
  assert.equal(v.rhythm!.wakeVaries, 0);
});

test("sleep: without stages the total is shown and the stages are left blank", () => {
  const v = sleepView(make(20, () => ({ night: { asleep: 420, stages: false } })), TODAY, 480, undefined);
  assert.equal(v.night!.total, "7h 00m");
  assert.ok(v.usual.every((s) => s.now == null && s.usual == null));
  assert.equal(v.nights.at(-1)!.parts[0]!.key, "whole");
});

test("sleep: with nothing recorded it says so", () => {
  const v = sleepView(make(0, () => null), TODAY, 480, undefined);
  assert.equal(v.headline.verdict, "No sleep recorded yet.");
  assert.equal(v.night, null);
  assert.equal(v.rhythm, null);
});
