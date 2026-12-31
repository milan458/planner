// Strength plans from fixed rules: the main movements spread over the week, and
// weights that follow what was logged last time.
import type { Exercise } from "@/lib/data/types";
import { addDays, dateRange, daysBetween } from "@/lib/date";
import { LB, type Units } from "@/lib/format";
import type { Answers, DraftSession, Kit } from "./types";

type Move = Record<Kit, string> & { reps: [number, number]; lower?: boolean };
const moves = {
  squat: { gym: "Back squat", dumbbells: "Goblet squat", none: "Bodyweight squat", reps: [5, 8], lower: true },
  hinge: { gym: "Romanian deadlift", dumbbells: "Dumbbell deadlift", none: "Single-leg hip hinge", reps: [8, 12], lower: true },
  lunge: { gym: "Split squat", dumbbells: "Split squat", none: "Reverse lunge", reps: [8, 12], lower: true },
  push: { gym: "Bench press", dumbbells: "Dumbbell bench press", none: "Push-up", reps: [5, 8] },
  press: { gym: "Overhead press", dumbbells: "Dumbbell shoulder press", none: "Pike push-up", reps: [6, 10] },
  row: { gym: "Cable row", dumbbells: "Dumbbell row", none: "Inverted row", reps: [8, 12] },
  pull: { gym: "Lat pulldown", dumbbells: "Dumbbell pullover", none: "Superman, seconds", reps: [8, 12] },
  glute: { gym: "Hip thrust", dumbbells: "Glute bridge", none: "Glute bridge", reps: [8, 12], lower: true },
  calf: { gym: "Calf raise", dumbbells: "Calf raise", none: "Calf raise", reps: [12, 15], lower: true },
  arms: { gym: "Biceps curl", dumbbells: "Dumbbell curl", none: "Triceps dip", reps: [8, 12] },
  plank: { gym: "Plank, seconds", dumbbells: "Plank, seconds", none: "Plank, seconds", reps: [30, 60] },
  bug: { gym: "Dead bug", dumbbells: "Dead bug", none: "Dead bug", reps: [8, 12] },
} satisfies Record<string, Move>;
type Name = keyof typeof moves;

const days: Record<string, { title: string; legs: boolean; moves: Name[] }> = {
  A: { title: "Full body A", legs: true, moves: ["squat", "push", "row", "plank", "hinge", "calf"] },
  B: { title: "Full body B", legs: true, moves: ["hinge", "press", "pull", "bug", "lunge", "glute"] },
  C: { title: "Full body C", legs: true, moves: ["lunge", "push", "row", "glute", "plank", "arms"] },
  U: { title: "Upper body", legs: false, moves: ["push", "row", "press", "pull", "arms", "plank"] },
  L: { title: "Lower body", legs: true, moves: ["squat", "hinge", "calf", "bug", "lunge", "glute"] },
};

export function strengthPlan(a: Answers, weeks: { start: string; count: number }, runs: DraftSession[]) {
  const on = [...a.strengthDays].sort((x, y) => x - y);
  const race = runs.find((r) => r.kind === "race")?.date;
  const hard = new Set(runs.filter((r) => r.kind !== "easy").map((r) => r.date));
  const size = { 30: 4, 45: 5, 60: 6 }[a.minutes];

  const sessions: DraftSession[] = [];
  const orders = on.length >= 4 ? [["U", "L", "U", "L"], ["L", "U", "L", "U"]] : [["A", "B", "C"].slice(0, on.length)];
  for (let w = 0; w < weeks.count; w++) {
    const monday = addDays(weeks.start, w * 7);
    // Legs the day before a long or hard run is the arrangement to avoid.
    const clash = (order: string[]) => order.filter((key, i) => days[key]!.legs && hard.has(addDays(monday, on[i]! + 1))).length;
    const order = orders.slice().sort((x, y) => clash(x) - clash(y))[0]!;
    const light = w === 0 || w % 4 === 3 || (race != null && w === weeks.count - 1);
    on.forEach((d, i) => {
      const date = addDays(monday, d);
      if (race && daysBetween(date, race) < 4) return;
      const day = days[order[i]!]!;
      const exercises = day.moves.slice(0, size).map((m): Exercise => {
        const [low, high] = moves[m].reps;
        const name = moves[m][a.kit];
        const held = name.includes("seconds");
        return { name, sets: light ? 2 : 3, low: held ? 20 : a.kit === "none" && low < 8 ? 8 : low, high: held ? 45 : a.kit === "none" && high < 15 ? 15 : high };
      });
      sessions.push({
        id: "", date, type: "strength", kind: "strength", title: day.title, time: null, distanceM: null, targetHr: null, durationS: a.minutes * 60, exercises,
        note: light ? "A lighter week. Leave plenty in reserve." : "Stop each set with about 2 good reps left.",
      });
    });
  }
  const warnings: string[] = [];
  const long = runs.find((r) => r.kind === "long");
  if (long && on.some((d) => dateRange(weeks.start, addDays(weeks.start, 6))[d] && d === a.longDay)) warnings.push("One strength day is also your long-run day. Do the run first, or pick another day.");
  if (a.kit === "none" && sessions.some((s) => s.exercises!.some((e) => e.name === "Inverted row"))) warnings.push("The inverted row needs a low bar that cannot tip or move. Skip it if you have none.");
  return { sessions, warnings };
}

export type LastSet = { date: string; reps: number; weightKg: number | null };
const noWeight = /push-?up|bodyweight|dead ?bug|lunge|superman|single-leg|inverted|dip\b|bridge|plank/i;
const legs = /squat|deadlift|hip thrust/i;

/** What to aim for today, from the last time this exercise was logged. */
export function aim(e: Exercise, last: LastSet | undefined, today: string, units: Units): { reps: number; weightKg: number | null; why: string } {
  const held = e.name.includes("seconds");
  if (!last) return { reps: e.low, weightKg: null, why: held ? "First time: stop before your form slips." : noWeight.test(e.name) ? "First time: stop with about 2 good reps spare." : "First time: pick a weight that leaves 2 good reps spare." };
  if (daysBetween(last.date, today) > 28) return { reps: e.low, weightKg: last.weightKg, why: "It has been a while, so start low again." };
  if (last.reps < e.high) return { reps: Math.max(e.low, last.reps + (held ? 5 : 1)), weightKg: last.weightKg, why: held ? "A little longer than last time." : "One more rep than last time." };
  if (!last.weightKg) return { reps: e.high, weightKg: null, why: "You reached the top. Slow each rep down to make it harder." };
  const step = legs.test(e.name) && !/dumbbell|goblet|split/i.test(e.name) ? (units === "mi" ? 10 / LB : 5) : units === "mi" ? 5 / LB : 2.5;
  return { reps: e.low, weightKg: last.weightKg + step, why: "You reached the top last time, so add a little weight." };
}
