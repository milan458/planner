import type { Db } from "@/lib/db/open";
import type { PlanSession, StrengthSet, Workout, WorkoutType } from "./types";

type Row = { id: number; date: string; time: number | null; type: WorkoutType; title: string; note: string | null; distance_m: number | null; duration_s: number | null; target_hr: number | null };

/** Planned sessions, each matched to the workout of the same type done that day. */
export function readPlan(db: Db, from: string, to: string, workouts: Workout[]): PlanSession[] {
  const used = new Set<string>();
  return db.all<Row>("SELECT * FROM plan_session WHERE date BETWEEN ? AND ? ORDER BY date, time, id", from, to).map((r) => {
    const match = workouts.find((w) => w.date === r.date && w.type === r.type && !used.has(w.id));
    if (match) used.add(match.id);
    return {
      id: r.id, date: r.date, time: r.time, type: r.type, title: r.title, note: r.note,
      distanceM: r.distance_m, durationS: r.duration_s, targetHr: r.target_hr, workoutId: match?.id ?? null,
    };
  });
}

export const readSets = (db: Db, date: string): StrengthSet[] =>
  db
    .all<{ id: number; exercise: string; sets: number; reps: number; weight_kg: number | null }>("SELECT id, exercise, sets, reps, weight_kg FROM strength_set WHERE date = ? ORDER BY id", date)
    .map(({ weight_kg, ...s }) => ({ ...s, weightKg: weight_kg }));
