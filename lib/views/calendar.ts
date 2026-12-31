import type { Dataset } from "@/lib/data/dataset";
import type { PlanSession, Workout, WorkoutType } from "@/lib/data/types";
import { eventTime, type DayEvent } from "@/lib/calendars";
import { addDays, addMonths, daysBetween, monthName, weekday } from "@/lib/date";
import { distance, hm, metresPer, plural, type Units } from "@/lib/format";

export type CellItem = { key: string; type: WorkoutType | null; name: string; size: string; state: "done" | "planned" | "missed" | "yours" };

const size = (metres: number | null, seconds: number | null, units: Units) =>
  metres ? `${distance(metres, units)} ${units}` : seconds ? hm(seconds / 60) : "";

/** Whole weeks, Monday first, that cover a month. */
export function monthSpan(month: string) {
  const from = addDays(month, -weekday(month));
  const last = addDays(addMonths(month, 1), -1);
  return { from, to: addDays(last, 6 - weekday(last)), last };
}

export function dayItems(date: string, today: string, workouts: Workout[], plan: PlanSession[], units: Units, own: DayEvent[] = []): CellItem[] {
  const done = workouts.filter((w) => w.date === date).map((w): CellItem => ({ key: w.id, type: w.type, name: w.name, size: size(w.distanceM, w.durationS, units), state: "done" }));
  const open = plan
    .filter((p) => p.date === date && !p.workoutId)
    .map((p): CellItem => ({ key: `plan-${p.id}`, type: p.type, name: p.title, size: size(p.distanceM, p.durationS, units), state: p.kind === "event" ? (date < today ? "done" : "planned") : date < today ? "missed" : "planned" }));
  const yours = own.filter((e) => e.date === date).map((e, i): CellItem => ({ key: `own-${i}`, type: null, name: e.title, size: eventTime(e), state: "yours" }));
  return [...done, ...open, ...yours];
}

export function calendarView(data: Dataset, plan: PlanSession[], month: string, units: Units, own: DayEvent[] = []) {
  const { today, workouts } = data;
  const { from, to, last } = monthSpan(month);
  const cells = Array.from({ length: daysBetween(from, to) + 1 }, (_, i) => {
    const date = addDays(from, i);
    return { date, inMonth: date >= month && date <= last, items: dayItems(date, today, workouts, plan, units, own) };
  });

  const inMonth = <T extends { date: string }>(list: T[]) => list.filter((x) => x.date >= month && x.date <= last);
  const done = inMonth(workouts);
  const planned = inMonth(plan);
  const ahead = planned.filter((p) => p.kind !== "event" && !p.workoutId && p.date >= today);
  const metres = (type: WorkoutType) => done.filter((w) => w.type === type).reduce((sum, w) => sum + (w.distanceM ?? 0), 0);
  const runAhead = ahead.filter((p) => p.type === "run").reduce((sum, p) => sum + (p.distanceM ?? 0), 0);

  // Running total by day against the same day last month.
  const total = (start: string, end: string) => {
    let sum = 0;
    return Array.from({ length: daysBetween(start, end) + 1 }, (_, i) => {
      const d = addDays(start, i);
      for (const w of workouts) if (w.date === d && w.type === "run") sum += w.distanceM ?? 0;
      return sum / metresPer(units);
    });
  };
  const known = data.dates[0];
  const before = addMonths(month, -1);
  const thisMonth = month > today ? [] : total(month, last < today ? last : today);
  const lastMonth = known && known <= before ? total(before, addDays(month, -1)) : [];

  const verdict = `${monthName(month)}.`;
  const fact = [done.length ? `${plural(done.length, "session")} done` : null, ahead.length ? `${ahead.length} ahead` : null].filter(Boolean).join(", ");
  return {
    headline: { verdict, fact: fact ? `${fact}.` : "Nothing planned yet." },
    cells, hasRuns: workouts.some((w) => w.type === "run"), run: metres("run"), ride: metres("ride"), runAhead,
    distance: { thisMonth, lastMonth, lastName: monthName(before) },
  };
}
