import type { Dataset } from "@/lib/data/dataset";
import type { PlanSession } from "@/lib/data/types";
import { addDays, daysBetween, monthDay, weekday } from "@/lib/date";
import { distance, hm, metresPer, plural, type Units } from "@/lib/format";
import { byWeek } from "@/lib/plans";
import { goals, type Answers, type Draft } from "@/lib/plans/types";
import type { ActivePlan } from "@/lib/plans/store";

export const planName = (a: Answers) => (!a.runs ? "Strength" : `${goals[a.goal].name}${a.strength ? " and strength" : ""}`);
export const sessionSize = (s: { type: string; distanceM: number | null; durationS: number | null }, units: Units) =>
  [s.distanceM ? `${distance(s.distanceM, units)} ${units}` : null, s.durationS ? `${s.type === "run" ? "about " : ""}${hm(s.durationS / 60)}` : null].filter(Boolean).join(", ");

/** "26.5 km", "16.0 km and the race", or "2 sessions" without any running. */
export const weekSize = (w: { runM: number; race: boolean; sessions: unknown[] }, units: Units) =>
  w.runM || w.race ? `${distance(w.runM, units)} ${units}${w.race ? " and the race" : ""}` : plural(w.sessions.length, "session");

/** The line under the name in the sidebar while a plan is in use. */
export function planLine(plan: ActivePlan, today: string) {
  const { answers: a } = plan;
  const total = Math.round((daysBetween(plan.start, plan.end) + 1) / 7);
  const race = a.runs && a.goal !== "fitness";
  if (race && today === a.raceDate) return `${goals[a.goal].name} is today.`;
  return `${race ? `${goals[a.goal].name} on ${monthDay(a.raceDate)}` : planName(a)}. ${today < plan.start ? `The plan starts ${monthDay(plan.start)}.` : `Week ${Math.floor(daysBetween(plan.start, today) / 7) + 1} of ${total}.`}`;
}

export function draftView(d: Draft, units: Units) {
  const weeks = byWeek(d.sessions, d.start, d.end);
  const race = d.sessions.find((s) => s.kind === "race");
  const runs = d.sessions.filter((s) => s.type === "run" && s !== race);
  const strength = d.sessions.filter((s) => s.type === "strength").length;
  const longest = Math.max(0, ...runs.map((s) => s.distanceM ?? 0));
  const bars = weeks.map((w, i) => ({
    value: w.runM / metresPer(units), tip: `Week ${i + 1}, ${monthDay(w.monday)} · ${weekSize(w, units)}`, label: i % (weeks.length > 12 ? 4 : 2) === 0 ? String(i + 1) : undefined,
  }));
  const biggest = Math.max(0, ...bars.map((b) => b.value));
  return {
    weeks, bars, runs: runs.length, strength, longest: longest ? `${distance(longest, units)} ${units}` : null, biggest: `${biggest.toFixed(1)} ${units}`,
    first: `${bars[0]?.value.toFixed(1) ?? 0} ${units}`,
    headline: { verdict: d.changes ? "Your changed plan." : `${weeks.length} weeks, ready to check.`, fact: "Nothing is on your Calendar until you say so." },
    summary: [runs.length ? plural(runs.length, "run") : null, race ? "race day" : null, strength ? plural(strength, "strength session") : null].filter(Boolean).join(", "),
  };
}

export function activeView(plan: ActivePlan, sessions: PlanSession[], data: Dataset, units: Units) {
  const { today } = data;
  const mine = sessions.filter((s) => s.planId === plan.id);
  const monday = today < plan.start ? plan.start : addDays(today, -weekday(today));
  const state = (s: PlanSession) => (s.workoutId ? "done" : s.date < today ? "missed" : s.date === today ? "today" : "planned") as "done" | "missed" | "today" | "planned";
  const due = mine.filter((s) => s.date < today || s.workoutId);
  const done = due.filter((s) => s.workoutId).length;
  const total = Math.round((daysBetween(plan.start, plan.end) + 1) / 7);
  const week = Math.floor(daysBetween(plan.start, monday) / 7) + 1;
  const missed = mine.filter((s) => s.date >= addDays(today, -7) && s.date < today && !s.workoutId).length;
  const runM = (from: string) => data.workouts.filter((w) => w.type === "run" && w.date >= from && w.date <= addDays(from, 6)).reduce((sum, w) => sum + (w.distanceM ?? 0), 0);
  const planM = (from: string) => mine.filter((s) => s.type === "run" && s.kind !== "race" && s.date >= from && s.date <= addDays(from, 6)).reduce((sum, s) => sum + (s.distanceM ?? 0), 0);
  const per = metresPer(units);
  const mondays = Array.from({ length: total }, (_, i) => addDays(plan.start, i * 7 - weekday(plan.start)));
  const next = mine.find((s) => s.type === "strength" && s.date >= today && !s.workoutId) ?? null;
  return {
    monday, week, total, done, due: due.length, missed, next,
    lightened: mine.some((s) => s.date >= today && s.date <= addDays(today, 6) && s.note?.startsWith("Made lighter")),
    list: mine.filter((s) => s.date >= monday && s.date <= addDays(monday, 6)).map((s) => ({ ...s, state: state(s) })),
    run: { done: distance(runM(monday), units), planned: distance(planM(monday), units), any: planM(monday) > 0 },
    bars: mondays.map((m, i) => ({ value: planM(m) / per, on: m === monday, tip: `Week ${i + 1}, ${monthDay(m)} · ${distance(planM(m), units)} ${units} planned${m <= today ? `, ${distance(runM(m), units)} done` : ""}`, label: i % (total > 12 ? 4 : 2) === 0 ? String(i + 1) : undefined })),
    headline: {
      verdict: today < plan.start ? "Your plan is ready." : `Week ${week} of ${total}.`,
      fact: today < plan.start ? `It starts on ${monthDay(plan.start)}.` : due.length ? `${done} of ${plural(due.length, "session")} done so far.` : "The first session is coming up.",
    },
  };
}
