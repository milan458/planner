import { isDate } from "@/lib/date";
import type { Db } from "@/lib/db/open";
import { LB, metresPer, type Units } from "@/lib/format";
import { typeNames, workoutTypes, type Exercise, type PlanSession, type SessionKind, type StrengthSet, type Workout, type WorkoutType } from "./types";

type Row = { id: number; date: string; time: number | null; type: WorkoutType; title: string; note: string | null; distance_m: number | null; duration_s: number | null; target_hr: number | null; plan_id: string | null; kind: SessionKind | null; exercises: string | null };

/** Planned sessions, each matched to the workout of the same type done that day. */
export function readPlan(db: Db, from: string, to: string, workouts: Workout[]): PlanSession[] {
  const used = new Set<string>();
  return db.all<Row>("SELECT * FROM plan_session WHERE date BETWEEN ? AND ? ORDER BY date, time, id", from, to).map((r) => {
    const match = r.kind === "event" ? undefined : workouts.find((w) => w.date === r.date && w.type === r.type && !used.has(w.id));
    if (match) used.add(match.id);
    return {
      id: r.id, date: r.date, time: r.time, type: r.type, title: r.title, note: r.note,
      distanceM: r.distance_m, durationS: r.duration_s, targetHr: r.target_hr, workoutId: match?.id ?? null,
      planId: r.plan_id, kind: r.kind, exercises: r.exercises ? (JSON.parse(r.exercises) as Exercise[]) : null,
    };
  });
}

export const readSets = (db: Db, date: string): StrengthSet[] =>
  db
    .all<{ id: number; exercise: string; sets: number; reps: number; weight_kg: number | null }>("SELECT id, exercise, sets, reps, weight_kg FROM strength_set WHERE date = ? ORDER BY id", date)
    .map(({ weight_kg, ...s }) => ({ ...s, weightKg: weight_kg }));

// What the forms on Calendar send. Anything out of range is refused, never stored.
const num = (form: FormData, key: string, min: number, max: number) => {
  const text = String(form.get(key) ?? "").trim();
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) && n >= min && n <= max ? n : undefined;
};
const words = (form: FormData, key: string, max: number) => String(form.get(key) ?? "").trim().slice(0, max);

/** Returns a sentence to show when the form cannot be saved. */
export function addSession(db: Db, form: FormData, units: Units): string | null {
  const date = String(form.get("date"));
  const type = String(form.get("type")) as WorkoutType;
  if (!isDate(date) || !workoutTypes.includes(type)) return "Pick a kind of session.";
  const length = num(form, "distance", 0.1, 500);
  const minutes = num(form, "minutes", 1, 1440);
  if (length === undefined) return `Distance should be a number of ${units}, up to 500.`;
  if (minutes === undefined) return "Minutes should be a number from 1 to 1440.";
  const [h, m] = String(form.get("time") ?? "").split(":").map(Number);
  db.run(
    "INSERT INTO plan_session (date, time, type, title, note, distance_m, duration_s, target_hr) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)",
    date, h == null || m == null || Number.isNaN(h + m) ? null : h + m / 60, type,
    words(form, "title", 60) || typeNames[type], words(form, "note", 200) || null,
    length == null ? null : length * metresPer(units), minutes == null ? null : minutes * 60,
  );
  return null;
}

export function addSet(db: Db, form: FormData, units: Units): string | null {
  const date = String(form.get("date"));
  const exercise = words(form, "exercise", 60);
  const sets = num(form, "sets", 1, 30);
  const reps = num(form, "reps", 1, 200);
  const weight = num(form, "weight", 0, 1000);
  if (!isDate(date) || !exercise) return "Name the exercise.";
  if (!sets || !reps) return "Sets and reps should be whole numbers above zero.";
  if (weight === undefined) return "Weight should be a number, or empty for body weight.";
  db.run("INSERT INTO strength_set (date, exercise, sets, reps, weight_kg) VALUES (?, ?, ?, ?, ?)", date, exercise, Math.round(sets), Math.round(reps), weight && (units === "mi" ? weight / LB : weight));
  return null;
}

export const removeSession = (db: Db, id: number) => void db.run("DELETE FROM plan_session WHERE id = ?", id);
export const removeSet = (db: Db, id: number) => void db.run("DELETE FROM strength_set WHERE id = ?", id);

/** Moves a session to another day. Returns a sentence when it cannot. */
export function moveSession(db: Db, id: number, date: unknown): string | null {
  if (!isDate(date)) return "Pick a day to move it to.";
  db.run("UPDATE plan_session SET date = ? WHERE id = ?", date, id);
  return null;
}
