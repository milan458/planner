// Run plans from fixed rules: start from what the person already runs, grow by
// at most 7% a week, ease back every fourth week, and taper before a race.
import type { SessionKind } from "@/lib/data/types";
import { addDays, daysBetween, monthDay, weekday } from "@/lib/date";
import { clamp, distance, metresPer, type Units } from "@/lib/format";
import { goals, type Answers, type DraftSession, type Goal } from "./types";

const GROWTH = 1.07;
const EASIER = 0.75;
export const MAX_WEEKS = 24;
const MIN_WEEKS = 4;

/** Kilometres: the biggest week, the longest run, and the longest run that makes the day comfortable. */
const targets: Record<Goal, { week: number; long: number; enough: number; taper: number[] }> = {
  "5k": { week: 40, long: 10, enough: 4, taper: [0.5] },
  "10k": { week: 50, long: 14, enough: 8, taper: [0.5] },
  half: { week: 60, long: 18, enough: 14, taper: [0.7, 0.4] },
  marathon: { week: 80, long: 32, enough: 26, taper: [0.75, 0.55, 0.3] },
  fitness: { week: 40, long: 14, enough: 0, taper: [] },
};

export const nextMonday = (today: string) => (weekday(today) === 0 ? today : addDays(today, 7 - weekday(today)));

/** Whole weeks, Monday first. Null when a race leaves too little time. */
export function planWeeks(a: Pick<Answers, "runs" | "goal" | "raceDate" | "weeks">, today: string) {
  const first = nextMonday(today);
  if (!a.runs || a.goal === "fitness") return { start: first, count: a.weeks };
  const last = addDays(a.raceDate, -weekday(a.raceDate));
  const count = daysBetween(first, last) / 7 + 1;
  if (count < MIN_WEEKS) return null;
  return count > MAX_WEEKS ? { start: addDays(last, -(MAX_WEEKS - 1) * 7), count: MAX_WEEKS } : { start: first, count };
}

/** Days apart in a repeating week. */
const apart = (a: number, b: number) => Math.min((a - b + 7) % 7, (b - a + 7) % 7);

export type RunFacts = { /** Seconds per km. */ pace: number | null; restingHr: number | null; maxHr: number | null };

export function runPlan(a: Answers, weeks: { start: string; count: number }, facts: RunFacts, units: Units) {
  const target = targets[a.goal];
  const race = a.goal === "fitness" ? null : a.raceDate;
  const days = [...a.runDays].sort((x, y) => x - y);
  const beginner = a.weekM < 8000;
  const least = beginner ? 2.5 : 3;
  const base = Math.max(a.weekM / 1000, least * Math.min(days.length, 3));
  const top = Math.max(target.week, base);
  const share = days.length === 1 ? 1 : days.length === 2 ? 0.6 : 0.45;
  const longTop = Math.max(Math.min(target.long, race && a.goal !== "marathon" ? target.long : 32), Math.min(a.longM / 1000, 32));

  // Rounded to half a kilometre or half a mile, whichever is shown.
  const unit = metresPer(units);
  const neat = (km: number) => Math.max(0.5, Math.round((km * 1000 * 2) / unit) / 2) * unit;
  const heart = (r: number) => (facts.restingHr && facts.maxHr ? Math.round(facts.restingHr + r * (facts.maxHr - facts.restingHr)) : null);
  const make = (date: string, kind: SessionKind, title: string, note: string, km: number, hr: number | null): DraftSession => {
    const metres = neat(km);
    return { id: "", date, type: "run", kind, title, note, time: null, distanceM: metres, durationS: facts.pace ? Math.round((metres / 1000) * facts.pace) : null, targetHr: hr, exercises: null };
  };

  const sessions: DraftSession[] = [];
  const build = weeks.count - target.taper.length;
  let level = base;
  let long = clamp(a.longM ? a.longM / 1000 : base * 0.35, least, longTop);
  let longest = 0;
  let hard = 0;

  for (let w = 0; w < weeks.count; w++) {
    const monday = addDays(weeks.start, w * 7);
    const taper = w >= build ? target.taper[w - build]! : null;
    const easier = taper == null && w % 4 === 3 && w < build - 1;
    if (w > 0 && taper == null && !easier) {
      level = Math.min(top, level * GROWTH);
      long = Math.min(longTop, long + Math.max(1, long * 0.08));
    }
    const volume = level * (taper ?? (easier ? EASIER : 1));
    const raceWeek = race != null && w === weeks.count - 1;
    // Nothing on the day before the race, or after it.
    const free = raceWeek ? days.filter((d) => addDays(monday, d) < addDays(race, -1)) : days;
    const longDay = raceWeek ? -1 : a.longDay;
    const longKm = longDay < 0 ? 0 : Math.max(least, Math.min(long * (taper ?? (easier ? EASIER : 1)), volume * share));
    longest = Math.max(longest, longKm);

    const settling = w < 2 && base < 15;
    const wanted = taper != null || easier || settling || beginner && w < 4 ? 0 : days.length >= 5 && base >= 35 ? 2 : days.length >= 3 ? 1 : 0;
    const hardDays: number[] = [];
    for (let i = 0; i < wanted; i++) {
      const gap = (d: number) => Math.min(...[longDay, ...hardDays].map((h) => apart(d, h)));
      const best = free.filter((d) => d !== longDay && !hardDays.includes(d) && gap(d) >= 2).sort((x, y) => gap(y) - gap(x) || x - y)[0];
      if (best != null) hardDays.push(best);
    }
    const hardKm = clamp(volume * 0.2, 4, 12);

    if (longDay >= 0) sessions.push(make(addDays(monday, longDay), "long", "Long run", "Easy enough to talk the whole way. Slower is fine.", longKm, heart(0.6)));
    for (const d of hardDays) {
      const date = addDays(monday, d);
      // Longer races lean on steady work, shorter ones on faster repeats.
      const steady = a.goal === "half" || a.goal === "marathon" ? hard % 3 !== 2 : hard % 2 === 0;
      hard++;
      if (steady) sessions.push(make(date, "tempo", "Tempo run", `10 minutes easy, then ${distance(neat(hardKm / 2), units)} ${units} at a pace where you can say only a few words, then easy to the end.`, hardKm, heart(0.82)));
      else sessions.push(make(date, "intervals", "Intervals", `10 minutes easy, then ${clamp(Math.round((hardKm * 0.45) / 0.8), 3, 8)} × 800 m hard with 2 minutes of easy jogging between, then easy to the end.`, hardKm, null));
    }

    // What is left is easy running, on fewer days when it would come to too little.
    let left = Math.max(0, volume - longKm - hardDays.length * hardKm);
    const easyDays = free.filter((d) => d !== longDay && !hardDays.includes(d));
    while (easyDays.length > 1 && left / easyDays.length < least) easyDays.splice(easyDays.map((d) => Math.min(...[longDay, ...hardDays].filter((h) => h >= 0).map((h) => apart(d, h)), 7)).reduce((min, g, i, all) => (g < all[min]! ? i : min), 0), 1);
    if (left < least * 0.6 && hardDays.length + (longDay >= 0 ? 1 : 0) > 0) left = 0;
    if (left) for (const d of easyDays) {
      const km = clamp(left / easyDays.length, least, longKm ? Math.max(least, longKm * 0.85) : 10);
      sessions.push(make(addDays(monday, d), "easy", beginner && w < 6 ? "Run and walk" : "Easy run", beginner && w < 6 ? "Run for 2 minutes, walk for 1, and repeat. Run more of it as it gets easier." : "Easy enough to hold a conversation.", km, heart(0.58)));
    }
    if (raceWeek) sessions.push({ id: "", date: race, type: "run", kind: "race", title: goals[a.goal].name, note: "Race day. Start slower than you want to.", time: null, distanceM: goals[a.goal].metres, durationS: null, targetHr: null, exercises: null });
  }

  const warnings: string[] = [];
  if (race && longest < target.enough) warnings.push(`There is not much time before this race. The longest run in this plan is ${distance(longest * 1000, units, 0)} ${units}, and ${distance(target.enough * 1000, units, 0)} ${units} or more is the usual aim. A later date would be kinder.`);
  if (race && weeks.count === MAX_WEEKS) warnings.push(`The race is a long way off, so the plan starts on ${monthDay(weeks.start)}. Until then, keep running what you run now.`);
  return { sessions, warnings };
}
