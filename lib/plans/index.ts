import type { Dataset } from "@/lib/data/dataset";
import { isDate, addDays, dateRange, daysBetween, weekday } from "@/lib/date";
import { metresPer, plural, type Units } from "@/lib/format";
import type { Settings } from "@/lib/settings";
import { planWeeks, runPlan } from "./run";
import { strengthPlan } from "./strength";
import { goals, kits, type Answers, type Draft, type DraftSession, type Goal, type Kit } from "./types";

/** Where the person is now, from their own runs. Null where there is nothing to go on. */
export function startingPoint(data: Dataset) {
  const { today, workouts } = data;
  const runs = workouts.filter((w) => w.type === "run" && w.distanceM && w.date > addDays(today, -42));
  // The last four weeks up to today. Less history than that would make the average too low.
  const month = runs.filter((w) => w.date > addDays(today, -28));
  const weekM = month.length ? month.reduce((sum, w) => sum + w.distanceM!, 0) / 4 : null;
  const paces = runs.filter((w) => w.distanceM! >= 2000).map((w) => w.durationS / (w.distanceM! / 1000)).sort((a, b) => a - b);
  return {
    weekM, runs: month.length,
    longM: runs.length ? Math.max(...runs.map((w) => w.distanceM!)) : null,
    // The middle one, so a race or a walk home does not decide it.
    pace: paces.length >= 3 ? paces[Math.floor(paces.length / 2)]! : null,
    restingHr: data.restingFor(today), maxHr: data.maxHr,
  };
}

/** Reads the form. A string is what to fix. */
export function parseAnswers(form: FormData, today: string, units: Units): Answers | string {
  const days = (key: string) => [...new Set(form.getAll(key).map(Number))].filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  const number = (key: string) => (String(form.get(key) ?? "").trim() === "" ? NaN : Number(form.get(key)));
  const goal = String(form.get("goal")) as Goal;
  const kit = String(form.get("kit")) as Kit;
  const a: Answers = {
    runs: form.get("runs") === "on", strength: form.get("strength") === "on",
    goal: goal in goals ? goal : "fitness", kit: kit in kits ? kit : "gym",
    raceDate: String(form.get("raceDate") ?? ""), weeks: [6, 8, 12, 16].includes(number("weeks")) ? number("weeks") : 8,
    runDays: days("runDay"), longDay: number("longDay"), strengthDays: days("strengthDay"),
    weekM: number("week") * metresPer(units), longM: number("long") * metresPer(units),
    minutes: ([30, 45, 60] as const).find((m) => m === number("minutes")) ?? 45,
  };
  if (!a.runs && !a.strength) return "Choose runs, strength, or both.";
  if (a.runs) {
    if (!a.runDays.length) return "Pick at least one day to run.";
    if (a.runDays.length > 6) return "Keep at least one day a week without a run.";
    if (!a.runDays.includes(a.longDay)) return "The long run should be on one of your run days.";
    if (!(a.weekM >= 0 && a.weekM <= 250_000)) return "Fill in how far you run in a week now. Zero is fine.";
    if (!(a.longM >= 0 && a.longM <= 100_000)) return "Fill in your longest recent run. Zero is fine.";
    if (a.goal !== "fitness") {
      if (!isDate(a.raceDate) || a.raceDate <= today) return "Pick the date of your race.";
      if (daysBetween(today, a.raceDate) > 730) return "Pick a race within the next two years.";
      if (!planWeeks(a, today)) return "That race is less than 4 weeks away, which is too soon for a plan. Pick a later one, or choose General fitness.";
    }
  } else {
    // Unused, but kept as plain numbers.
    Object.assign(a, { goal: "fitness", raceDate: "", runDays: [], longDay: 6, weekM: 0, longM: 0 });
  }
  if (a.strength && (!a.strengthDays.length || a.strengthDays.length > 4)) return "Pick 1 to 4 days for strength.";
  if (!a.strength) a.strengthDays = [];
  return a;
}

const inOrder = (list: DraftSession[]) => list.sort((a, b) => a.date.localeCompare(b.date) || a.type.localeCompare(b.type));
export const numbered = (list: DraftSession[]) => inOrder(list).map((s, i) => ({ ...s, id: `s${i + 1}` }));

export function makeDraft(a: Answers, data: Dataset, settings: Settings): Draft {
  const weeks = planWeeks(a, data.today)!;
  const runs = a.runs ? runPlan(a, weeks, startingPoint(data), settings.units) : { sessions: [], warnings: [] };
  const strength = a.strength ? strengthPlan(a, weeks, runs.sessions) : { sessions: [], warnings: [] };
  return {
    answers: a, start: weeks.start, end: addDays(weeks.start, weeks.count * 7 - 1), changes: null, before: null, talk: null,
    sessions: numbered([...runs.sessions, ...strength.sessions]), warnings: [...runs.warnings, ...strength.warnings],
  };
}

/** The next 7 days made lighter: a quarter less running, all of it easy, and one set fewer. */
export function ease(sessions: DraftSession[], from: string, units: Units): DraftSession[] {
  const half = metresPer(units) / 2;
  return sessions.map((s) => {
    if (s.date < from || daysBetween(from, s.date) > 6 || s.kind === "race") return s;
    if (s.exercises) return { ...s, note: "Made lighter. Leave plenty in reserve.", exercises: s.exercises.map((e) => ({ ...e, sets: Math.max(1, e.sets - 1) })) };
    if (s.type !== "run" || !s.distanceM) return s;
    const metres = Math.max(half, Math.round((s.distanceM * 0.75) / half) * half);
    const hard = s.kind === "tempo" || s.kind === "intervals";
    return { ...s, distanceM: metres, durationS: s.durationS && Math.round((s.durationS * metres) / s.distanceM), ...(hard ? { kind: "easy" as const, title: "Easy run", targetHr: null } : {}), note: "Made lighter. Easy enough to hold a conversation." };
  });
}

/** Reasons the last week suggests an easier one. Empty when there are none. */
export function reasonsToEase(data: Dataset, settings: Settings, missed: number) {
  const days = dateRange(addDays(data.today, -6), data.today);
  const known = <T,>(list: (T | null | undefined)[]) => list.filter((x): x is T => x != null);
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const sleep = known(days.map((d) => data.days.get(d)?.sleep?.asleep));
  const ready = known(days.map((d) => data.derived.get(d)?.readiness));
  const out: string[] = [];
  if (missed >= 2) out.push(`${plural(missed, "planned session")} did not happen in the last 7 days.`);
  if (sleep.length >= 4 && settings.sleepGoalMin - mean(sleep) >= 60) out.push("You slept over an hour a night less than your goal.");
  if (ready.length >= 4 && mean(ready) < 60) out.push(`Your readiness averaged ${Math.round(mean(ready))}.`);
  return out;
}

/** Totals per week. The race is not training, so it is left out of the distance. */
export function byWeek(sessions: DraftSession[], start: string, end: string) {
  const first = addDays(start, -weekday(start));
  return Array.from({ length: Math.floor(daysBetween(first, end) / 7) + 1 }, (_, i) => {
    const monday = addDays(first, i * 7);
    const list = sessions.filter((s) => s.date >= monday && s.date <= addDays(monday, 6));
    return { monday, race: list.some((s) => s.kind === "race"), sessions: list, runM: list.filter((s) => s.type === "run" && s.kind !== "race").reduce((sum, s) => sum + (s.distanceM ?? 0), 0) };
  });
}
