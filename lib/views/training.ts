import type { Dataset } from "@/lib/data/dataset";
import { addDays, dateRange, daysBetween, shortDate, weekday } from "@/lib/date";
import { distance, hm, plural } from "@/lib/format";
import { reserve } from "@/lib/metrics";
import { muscleState, musclesFor } from "@/lib/metrics/muscles";
import type { Settings } from "@/lib/settings";

export function trainingView(data: Dataset, settings: Settings, setsByDate: Map<string, { exercise: string; sets: number }[]>) {
  const { today, derived, workouts, loads } = data;
  const now = derived.get(today);
  const ratio = now?.fitness && now.fatigue != null ? now.fatigue / now.fitness : null;

  const monday = addDays(today, -weekday(today));
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const start = addDays(monday, (i - 11) * 7);
    const days = dateRange(start, addDays(start, 6)).filter((d) => d <= today);
    const known = days.some((d) => derived.has(d));
    const load = days.reduce((sum, d) => sum + (derived.get(d)?.load ?? 0), 0);
    return { start, value: known ? Math.round(load) : null };
  });
  const full = weeks.slice(0, -1).map((w) => w.value).filter((v): v is number => v != null);
  const usual = full.length ? full.reduce((a, b) => a + b, 0) / full.length : null;
  const last7 = dateRange(addDays(today, -6), today).reduce((sum, d) => sum + (derived.get(d)?.load ?? 0), 0);

  const verdict = ratio == null ? "Getting to know you." : ratio < 0.8 ? "Fresh." : ratio <= 1.3 ? "On track." : "A heavy week.";
  const diff = usual ? Math.round((last7 / usual - 1) * 100) : null;
  const fact =
    ratio == null || diff == null
      ? "Fitness needs two weeks of workouts."
      : `The last 7 days are ${diff === 0 ? "right on" : `${Math.abs(diff)}% ${diff > 0 ? "over" : "under"}`} your usual week.`;

  const span = dateRange(addDays(today, -83), today);
  const series = span.map((d) => ({ date: d, fitness: derived.get(d)?.fitness ?? null, fatigue: derived.get(d)?.fatigue ?? null }));

  // Effort mix: minutes by average heart rate, as a share of the reserve.
  const mix = { easy: 0, moderate: 0, hard: 0, unknown: 0 };
  for (const w of workouts) {
    if (daysBetween(w.date, today) >= 28) continue;
    const resting = data.restingFor(w.date);
    const r = w.avgHr != null && resting != null && data.maxHr != null ? reserve(w.avgHr, resting, data.maxHr) : null;
    mix[r == null ? "unknown" : r < 0.6 ? "easy" : r < 0.75 ? "moderate" : "hard"] += w.durationS / 60;
  }

  const recent = workouts.filter((w) => daysBetween(w.date, today) < 14);
  const state = muscleState(
    recent.map((w) => ({ daysAgo: daysBetween(w.date, today), used: musclesFor(w.type, w.durationS / 60, setsByDate.get(w.date) ?? []) })),
  );
  const unscored = recent.filter((w) => loads.get(w.id) == null).length;

  return {
    headline: { verdict, fact },
    hasWorkouts: workouts.length > 0,
    muscles: recent.length ? state : null,
    load: {
      last7: Math.round(last7), usual, unscored,
      weeks: weeks.map((w, i) => ({
        value: w.value, on: i === 11, label: i % 3 === 2 ? (i === 11 ? "Now" : shortDate(w.start)) : "",
        tip: `Week of ${shortDate(w.start)} · ${w.value == null ? "no data" : `${w.value} load`}`,
      })),
    },
    fitness: { now: now?.fitness ?? null, fatigue: now?.fatigue ?? null, series },
    mix,
    recent: workouts.slice(-6).reverse().map((w) => {
      const load = loads.get(w.id);
      return {
        id: w.id, date: w.date, day: shortDate(w.date), name: w.name,
        detail: [w.distanceM ? `${distance(w.distanceM, settings.units)} ${settings.units}` : null, hm(w.durationS / 60)].filter(Boolean).join(" · "),
        load: load == null ? null : Math.round(load), hr: w.avgHr == null ? null : Math.round(w.avgHr),
      };
    }),
    summary: !workouts.length ? undefined : `${plural(recent.length, "workout")} in the last 14 days`,
  };
}
