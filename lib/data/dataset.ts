import type { Db } from "@/lib/db/open";
import { addDays, dateRange } from "@/lib/date";
import { normalRange, readiness, runningAverage, subScores, window60, workoutLoad, type Range, type Scores } from "@/lib/metrics";
import type { Settings } from "@/lib/settings";
import { mergeWorkouts } from "./merge";
import type { Day, Sleep, Workout, WorkoutType } from "./types";

type DailyRow = { date: string; source: string; hrv: number | null; resting_hr: number | null; overnight_low: number | null; breathing: number | null; oxygen: number | null; steps: number | null };
type SleepRow = { date: string; source: string; start: string; end: string; deep: number | null; rem: number | null; light: number | null; awake: number | null; asleep: number | null };
type WorkoutRow = { id: string; source: string; date: string; start: string; type: WorkoutType; name: string; duration_s: number; distance_m: number | null; ascent_m: number | null; avg_hr: number | null; max_hr: number | null; route_state: string };

/** Sources in order of preference: the chosen main one, then by when they were connected. */
export function sourceOrder(db: Db, settings: Settings) {
  const ids = db.all<{ id: string }>("SELECT id FROM source ORDER BY connected_at, id").map((s) => s.id);
  return [...new Set([settings.mainSource, ...ids].filter(Boolean))];
}

const emptyDay = (): Day => ({ hrv: null, restingHr: null, overnightLow: null, breathing: null, oxygen: null, steps: null, sleep: null });

export type Dataset = ReturnType<typeof loadDataset>;

/** The last 15 months, with one answer per day chosen between sources, plus the derived series. */
export function loadDataset(db: Db, settings: Settings, today: string) {
  const from = addDays(today, -456);
  const order = sourceOrder(db, settings);
  const rank = (source: string) => (order.includes(source) ? order.indexOf(source) : order.length);
  const byRank = <T extends { source: string }>(rows: T[]) => rows.sort((a, b) => rank(a.source) - rank(b.source));

  const daily = byRank(db.all<DailyRow>("SELECT * FROM daily WHERE date BETWEEN ? AND ?", from, today));
  // HRV is not comparable between brands, so it always comes from a single one.
  const hrvSource = daily.find((r) => r.hrv != null)?.source;

  const days = new Map<string, Day>();
  const dayOf = (date: string) => days.get(date) ?? days.set(date, emptyDay()).get(date)!;
  for (const row of daily) {
    const day = dayOf(row.date);
    if (row.source === hrvSource) day.hrv = row.hrv;
    day.restingHr ??= row.resting_hr;
    day.overnightLow ??= row.overnight_low;
    day.breathing ??= row.breathing;
    day.oxygen ??= row.oxygen;
    day.steps ??= row.steps;
  }
  for (const row of byRank(db.all<SleepRow>("SELECT * FROM sleep WHERE date BETWEEN ? AND ?", from, today))) {
    const day = dayOf(row.date);
    if (day.sleep) continue;
    const staged = row.deep != null && row.rem != null && row.light != null ? row.deep + row.rem + row.light : null;
    const asleep = row.asleep ?? staged;
    if (asleep == null) continue;
    day.sleep = { start: row.start, end: row.end, deep: row.deep, rem: row.rem, light: row.light, awake: row.awake, asleep } satisfies Sleep;
  }

  const workouts = mergeWorkouts(
    byRank(db.all<WorkoutRow>("SELECT * FROM workout WHERE date BETWEEN ? AND ? ORDER BY start", from, today)).map(
      (r): Workout => ({
        id: r.id, source: r.source, date: r.date, start: r.start, type: r.type, name: r.name,
        durationS: r.duration_s, distanceM: r.distance_m, ascentM: r.ascent_m,
        avgHr: r.avg_hr, maxHr: r.max_hr, hasRoute: r.route_state === "done", ids: [r.id],
      }),
    ),
  );

  const seenMax = Math.max(0, ...workouts.map((w) => w.maxHr ?? 0));
  const maxHr = settings.maxHr ?? (seenMax > 100 ? seenMax : null);

  const first = [...days.keys(), ...workouts.map((w) => w.date)].sort()[0] ?? today;
  const dates = dateRange(first, today);

  // Resting heart rate for a load sum: that day's, or the average of the 60 days before.
  const restingFor = (date: string) => {
    const own = days.get(date)?.restingHr;
    if (own != null) return own;
    const near = window60(days, date, (d) => d.restingHr).filter((v): v is number => v != null);
    return near.length ? near.reduce((a, b) => a + b, 0) / near.length : null;
  };
  const loads = new Map<string, number | null>();
  const loadByDate = new Map<string, number>();
  for (const w of workouts) {
    const load = workoutLoad(w.durationS / 60, w.avgHr, restingFor(w.date), maxHr);
    loads.set(w.id, load);
    if (load != null) loadByDate.set(w.date, (loadByDate.get(w.date) ?? 0) + load);
  }
  const dailyLoad = dates.map((d) => loadByDate.get(d) ?? 0);
  const fitness = runningAverage(dailyLoad, 42);
  const fatigue = runningAverage(dailyLoad, 7);
  const firstLoad = dates.findIndex((d) => loadByDate.has(d));

  type Derived = { date: string; load: number; fitness: number | null; fatigue: number | null; hrvRange: Range | null; restingRange: Range | null; scores: Scores; readiness: number | null };
  const derived = new Map<string, Derived>();
  dates.forEach((date, i) => {
    const day = days.get(date);
    // Fitness means nothing until there are two weeks of training behind it.
    const known = firstLoad >= 0 && i - firstLoad >= 14;
    const hrvRange = normalRange(window60(days, date, (d) => d.hrv));
    const restingRange = normalRange(window60(days, date, (d) => d.restingHr));
    // Yesterday's training is what this morning has to recover from.
    const scores = subScores({
      hrv: day?.hrv ?? null, hrvRange, restingHr: day?.restingHr ?? null, restingRange,
      asleepMin: day?.sleep?.asleep ?? null, sleepGoalMin: settings.sleepGoalMin,
      fitness: known ? fitness[i - 1]! : null, fatigue: known ? fatigue[i - 1]! : null,
    });
    derived.set(date, {
      date, load: dailyLoad[i]!, fitness: known ? fitness[i]! : null, fatigue: known ? fatigue[i]! : null,
      hrvRange, restingRange, scores, readiness: readiness(scores),
    });
  });

  return { today, dates, days, workouts, loads, derived, maxHr, restingFor };
}
