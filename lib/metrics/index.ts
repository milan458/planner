// The derived metrics. Each is computed here and nowhere else.
import { addDays, dateRange } from "@/lib/date";
import { clamp } from "@/lib/format";

export type Range = { mean: number; sd: number; low: number; high: number };

export const RANGE_DAYS = 60;
export const RANGE_MIN = 14;

/** Mean plus or minus 1.3 standard deviations. Null until there are 14 readings. */
export function normalRange(values: (number | null | undefined)[]): Range | null {
  const v = values.filter((x): x is number => x != null);
  if (v.length < RANGE_MIN) return null;
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (v.length - 1));
  return { mean, sd, low: mean - 1.3 * sd, high: mean + 1.3 * sd };
}

/** Share of the heart-rate reserve in use, 0 to 1. */
export const reserve = (avg: number, resting: number, max: number) => clamp((avg - resting) / (max - resting), 0, 1);

/** minutes x r x 0.64 x e^(1.92 r) */
export function workoutLoad(minutes: number, avg: number | null, resting: number | null, max: number | null) {
  if (avg == null || resting == null || max == null || max <= resting) return null;
  const r = reserve(avg, resting, max);
  return minutes * r * 0.64 * Math.exp(1.92 * r);
}

/** Exponentially weighted running average, one value per day. */
export function runningAverage(daily: number[], days: number) {
  const k = 1 - Math.exp(-1 / days);
  let avg = 0;
  return daily.map((load) => (avg += (load - avg) * k));
}

export type Scores = { hrv: number | null; sleep: number | null; pulse: number | null; load: number | null };
export const WEIGHTS: Record<keyof Scores, number> = { hrv: 0.4, sleep: 0.25, pulse: 0.2, load: 0.15 };

// Sitting exactly on your normal scores 78; the edge of the normal range, 1.3 deviations out, scores 56.
const againstNormal = (z: number) => clamp(78 + 17 * z, 0, 100);

export function subScores(day: {
  hrv: number | null;
  hrvRange: Range | null;
  restingHr: number | null;
  restingRange: Range | null;
  asleepMin: number | null;
  sleepGoalMin: number;
  fitness: number | null;
  fatigue: number | null;
}): Scores {
  const z = (value: number | null, range: Range | null) =>
    value == null || !range || range.sd === 0 ? null : (value - range.mean) / range.sd;
  const hrv = z(day.hrv, day.hrvRange);
  const pulse = z(day.restingHr, day.restingRange);
  return {
    hrv: hrv == null ? null : againstNormal(hrv),
    // A lower resting heart rate is the better direction.
    pulse: pulse == null ? null : againstNormal(-pulse),
    // Every 1% short of the goal costs 1.6 points.
    sleep: day.asleepMin == null ? null : clamp(100 - Math.max(0, 1 - day.asleepMin / day.sleepGoalMin) * 160, 0, 100),
    // Full marks while the last week is at most 80% of what you are used to, then 8 points off per extra 10%.
    load: !day.fitness || day.fatigue == null ? null : clamp(100 - Math.max(0, day.fatigue / day.fitness - 0.8) * 80, 0, 100),
  };
}

/** A missing input shares its weight among the rest. No overnight inputs, no score. */
export function readiness(scores: Scores) {
  if (scores.hrv == null && scores.sleep == null && scores.pulse == null) return null;
  let sum = 0;
  let weight = 0;
  for (const key of Object.keys(WEIGHTS) as (keyof Scores)[]) {
    const score = scores[key];
    if (score == null) continue;
    sum += score * WEIGHTS[key];
    weight += WEIGHTS[key];
  }
  return sum / weight;
}

/**
 * Energy through the day, 6 AM to 10 PM. An estimate, not a measurement: a body-clock
 * rhythm that peaks mid-morning and early evening, minus the tiredness that builds
 * from waking, scaled by last night's sleep and today's readiness.
 */
export function energyEstimate({ wakeHour, asleepMin, sleepGoalMin, ready }: {
  wakeHour: number;
  asleepMin: number;
  sleepGoalMin: number;
  ready: number | null;
}) {
  const rested = clamp(asleepMin / sleepGoalMin, 0.4, 1.05);
  const base = 0.6 * rested * 100 + 0.4 * (ready ?? rested * 80);
  return Array.from({ length: 17 }, (_, i) => {
    const awake = 6 + i - wakeHour;
    if (awake < 0) return 15;
    const clockEffect = 10 * Math.sin(((awake - 1) / 12) * Math.PI) - 9 * Math.exp(-((awake - 7) ** 2) / 3);
    const inertia = 32 * Math.exp(-awake / 1.1);
    const tired = 2.1 * awake + 0.12 * awake ** 2;
    return Math.round(clamp(base + clockEffect - inertia - tired + 6, 5, 98));
  });
}

export const window60 = <T>(byDate: Map<string, T>, date: string, pick: (day: T) => number | null) =>
  dateRange(addDays(date, -RANGE_DAYS), addDays(date, -1)).map((d) => {
    const day = byDate.get(d);
    return day ? pick(day) : null;
  });

const HALF_LIFE_HOURS = 5;
/** Caffeine still in the body at an hour of the day. Hours past midnight run on: 25 is 1 AM. */
export const caffeineAt = (cups: { t: number; mg: number }[], hour: number) =>
  cups.reduce((sum, c) => sum + (hour >= c.t ? c.mg * 0.5 ** ((hour - c.t) / HALF_LIFE_HOURS) : 0), 0);

export const hoursInBed = (bedtime: number, wake: number) => (wake - bedtime + 24) % 24;
/** A bedtime after midnight belongs to the same evening. */
export const eveningHour = (bedtime: number) => (bedtime < 12 ? bedtime + 24 : bedtime);

/** A rough guess at tomorrow's readiness. Always shown as an estimate. */
export function tomorrowEstimate({ hours, caffeine, energy }: { hours: number; caffeine: number; energy: number | null }) {
  return Math.round(clamp(52 + Math.min(hours, 9) * 3.6 - caffeine * 0.08 + ((energy ?? 3) - 3), 40, 99));
}
