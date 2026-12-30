import type { Dataset } from "@/lib/data/dataset";
import type { Checkin, PlanSession } from "@/lib/data/types";
import { sampleEnergy } from "@/lib/data/sample";
import { addDays, clock, dateRange, hourOf, shortDate } from "@/lib/date";
import { compact, distance, hm, mmss, pace, type Units } from "@/lib/format";
import { energyEstimate, type Range } from "@/lib/metrics";
import type { Settings } from "@/lib/settings";

type Input = { data: Dataset; settings: Settings; now: { date: string; hour: number }; demo: boolean; checkin: Checkin | null; plan: PlanSession | null };

const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);
const DAYS = 14;

function trend(data: Dataset, today: string, pick: (d: { hrv: number | null; restingHr: number | null; overnightLow: number | null }) => number | null, unit: string) {
  return dateRange(addDays(today, 1 - DAYS), today).map((date) => {
    const day = data.days.get(date);
    const value = day ? pick(day) : null;
    return { value, tip: `${shortDate(date)} · ${value == null ? "no reading" : `${Math.round(value)} ${unit}`}` };
  });
}

function against(value: number | null, range: Range | null) {
  if (value == null) return { text: "No reading today", good: false };
  if (!range) return { text: "Learning your range", good: false };
  // Compared as shown, so a value printed as the edge of the range counts as inside it.
  const v = Math.round(value);
  if (v < Math.round(range.low)) return { text: "Below range", good: false };
  if (v > Math.round(range.high)) return { text: "Above range", good: false };
  return { text: "In range", good: true };
}
const normal = (range: Range | null) => (range ? `Your normal is ${Math.round(range.low)} to ${Math.round(range.high)}` : "Needs 14 readings to learn your normal");

export function headline(score: number | null, usual: number | null) {
  if (score == null) return { verdict: "No score yet.", fact: "It needs last night’s sleep, HRV or resting heart rate." };
  const verdict = score >= 75 ? "Good to go." : score >= 55 ? "Take it steady." : "Go easy today.";
  if (usual == null) return { verdict, fact: "Still learning what is usual for you." };
  const diff = Math.round(score) - Math.round(usual);
  const points = `${Math.abs(diff)} ${Math.abs(diff) === 1 ? "point" : "points"}`;
  return { verdict, fact: diff === 0 ? "Right on your usual." : `${points} ${diff > 0 ? "over" : "under"} your usual.` };
}

export function sessionStats(s: PlanSession, units: Units) {
  const stats: { value: string; label: string }[] = [];
  if (s.distanceM) stats.push({ value: distance(s.distanceM, units), label: units });
  if (s.distanceM && s.durationS && s.type === "run") stats.push({ value: pace(s.distanceM, s.durationS, units), label: `per ${units}` });
  if (s.durationS) stats.push({ value: mmss(s.durationS), label: "" });
  if (s.targetHr) stats.push({ value: String(s.targetHr), label: "bpm target" });
  return stats;
}

export function todayView({ data, settings, now, demo, checkin, plan }: Input) {
  const day = data.days.get(now.date);
  const derived = data.derived.get(now.date);
  const score = derived?.readiness ?? null;
  const past = dateRange(addDays(now.date, -90), addDays(now.date, -1))
    .map((d) => data.derived.get(d)?.readiness)
    .filter((v): v is number => v != null);
  const usual = past.length >= 14 ? mean(past) : null;

  const sleep = day?.sleep ?? null;
  const short = sleep ? settings.sleepGoalMin - sleep.asleep : 0;
  const energy = demo
    ? sampleEnergy
    : sleep && energyEstimate({ wakeHour: hourOf(sleep.end), asleepMin: sleep.asleep, sleepGoalMin: settings.sleepGoalMin, ready: score });
  const bedtime = checkin?.bedtime ?? 22.75;

  const resting = day?.restingHr ?? null;
  // Oura sends no resting heart rate through Apple Health, only what can be worked out from the night.
  const lowOnly = resting == null && day?.overnightLow != null && !derived?.restingRange;

  const steps = dateRange(addDays(now.date, -6), now.date).map((date) => ({ date, value: data.days.get(date)?.steps ?? null }));
  const yesterday = steps.at(-2)?.value ?? null;

  return {
    headline: headline(score, usual),
    readiness: { score, usual, scores: derived?.scores ?? { hrv: null, sleep: null, pulse: null, load: null } },
    energy: energy && { values: energy, now: now.hour, windDown: Math.min(22, Math.max(18, (bedtime < 12 ? bedtime + 24 : bedtime) - 1.75)) },
    hrv: { value: day?.hrv ?? null, state: against(day?.hrv ?? null, derived?.hrvRange ?? null), normal: normal(derived?.hrvRange ?? null), range: derived?.hrvRange ?? null, trend: trend(data, now.date, (d) => d.hrv, "ms") },
    resting: lowOnly
      ? { label: "Overnight low", value: day!.overnightLow, state: { text: "Calculated", good: false }, normal: "Lowest 5-minute average while asleep", trend: trend(data, now.date, (d) => d.overnightLow, "bpm") }
      : { label: "Resting HR", value: resting, state: against(resting, derived?.restingRange ?? null), normal: normal(derived?.restingRange ?? null), trend: trend(data, now.date, (d) => d.restingHr, "bpm") },
    session: plan && {
      title: plan.title, note: plan.note, done: plan.workoutId != null,
      when: plan.workoutId ? "Done" : plan.time == null ? "Planned for today" : `Planned for ${clock(plan.time).replace(":00", "")}`,
      stats: sessionStats(plan, settings.units), type: plan.type,
    },
    sleep: sleep && {
      ...sleep, total: hm(sleep.asleep), span: `${clock(hourOf(sleep.start))} to ${clock(hourOf(sleep.end))}`,
      note: Math.round(short) > 0 ? `${hm(short)} short of your goal`.replace(/^(\d+)m /, "$1 min ") : "You met your goal",
    },
    water: { ml: checkin?.waterMl ?? 0, goal: settings.waterGoalMl },
    steps: {
      value: yesterday == null ? null : compact(yesterday),
      days: steps.map(({ date, value }, i) => ({
        label: "SMTWTFS"[new Date(`${date}T00:00:00Z`).getUTCDay()]!, value, on: i === 5,
        tip: `${shortDate(date)} · ${value == null ? "no reading" : `${value.toLocaleString("en-US")} steps`}`,
      })),
    },
  };
}
