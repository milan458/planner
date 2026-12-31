import { randomUUID } from "node:crypto";
import type { Workout } from "@/lib/data/types";
import { readPlan } from "@/lib/data/plan";
import { toLocalIso } from "@/lib/date";
import type { Db } from "@/lib/db/open";
import { writeSettings } from "@/lib/settings";
import { numbered } from "./index";
import type { LastSet } from "./strength";
import { goals, type Answers, type Draft } from "./types";

/** The plan being looked at before it is used. There is one at most. */
export const readDraft = (db: Db): Draft | null => {
  const row = db.get<{ value: string }>("SELECT value FROM setting WHERE key = 'planDraft'");
  return row ? (JSON.parse(row.value) as Draft) : null;
};
export const writeDraft = (db: Db, draft: Draft | null) =>
  void (draft ? db.upsert("setting", ["key"], { key: "planDraft", value: JSON.stringify(draft) }) : db.run("DELETE FROM setting WHERE key = 'planDraft'"));

export type ActivePlan = { id: string; start: string; end: string; answers: Answers };
export function activePlan(db: Db, today: string): ActivePlan | null {
  const row = db.get<{ id: string; start: string; end: string; answers: string }>("SELECT id, start, end, answers FROM plan WHERE end >= ? ORDER BY created_at DESC LIMIT 1", today);
  return row ? { ...row, answers: JSON.parse(row.answers) as Answers } : null;
}

/** Sessions added by hand in the days a draft covers. */
export const byHand = (db: Db, draft: Draft, today: string) =>
  db.get<{ n: number }>("SELECT count(*) AS n FROM plan_session WHERE plan_id IS NULL AND kind IS NOT 'event' AND date BETWEEN ? AND ?", draft.changes ?? (draft.start > today ? draft.start : today), draft.end)!.n;

/** Puts the draft on the Calendar. What has already happened is never touched. */
export function useDraft(db: Db, draft: Draft, today: string, replaceByHand: boolean) {
  db.transaction(() => {
    const old = activePlan(db, today);
    const from = draft.changes ?? today;
    const keep = draft.changes && old ? old.id : null;
    const id = keep ?? randomUUID();
    db.run("DELETE FROM plan_session WHERE plan_id IS NOT NULL AND date >= ?", from);
    if (replaceByHand) db.run("DELETE FROM plan_session WHERE plan_id IS NULL AND kind IS NOT 'event' AND date BETWEEN ? AND ?", draft.start > from ? draft.start : from, draft.end);
    if (!keep) {
      db.run("DELETE FROM plan");
      db.run("INSERT INTO plan (id, created_at, start, end, answers) VALUES (?, ?, ?, ?, ?)", id, toLocalIso(Date.now()), draft.start, draft.end, JSON.stringify(draft.answers));
    }
    for (const s of draft.sessions)
      if (s.date >= from)
        db.run(
          "INSERT INTO plan_session (date, time, type, title, note, distance_m, duration_s, target_hr, plan_id, kind, exercises) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
          s.date, s.time, s.type, s.title, s.note, s.distanceM, s.durationS, s.targetHr, id, s.kind, s.exercises && JSON.stringify(s.exercises),
        );
    if (!keep && draft.answers.runs && draft.answers.goal !== "fitness")
      writeSettings(db, { goalName: goals[draft.answers.goal].name, goalDate: draft.answers.raceDate, planWeeks: Math.round((Date.parse(draft.end) - Date.parse(draft.start)) / 604_800_000) });
    writeDraft(db, null);
  });
}

/** Stops the plan: what is still ahead goes, what was done or missed stays. */
export function endPlan(db: Db, today: string, workouts: Workout[]) {
  db.transaction(() => {
    const done = new Set(readPlan(db, today, today, workouts).filter((s) => s.workoutId).map((s) => s.id));
    for (const { id } of db.all<{ id: number }>("SELECT id FROM plan_session WHERE plan_id IS NOT NULL AND date >= ?", today)) if (!done.has(id)) db.run("DELETE FROM plan_session WHERE id = ?", id);
    db.run("DELETE FROM plan");
    writeDraft(db, null);
  });
}

/** What is left of the plan in use, opened up for changes. Today is kept once it is done. */
export function draftFromPlan(db: Db, plan: ActivePlan, today: string, workouts: Workout[]): Draft {
  const ahead = readPlan(db, today, plan.end, workouts).filter((s) => s.planId === plan.id);
  const from = ahead.some((s) => s.date === today && s.workoutId) ? new Date(Date.parse(today) + 86_400_000).toISOString().slice(0, 10) : today;
  return {
    answers: plan.answers, start: from > plan.start ? from : plan.start, end: plan.end, changes: from, warnings: [], before: null, talk: null,
    sessions: numbered(ahead.filter((s) => s.date >= from).map(({ id, workoutId: _, planId: __, ...s }) => ({ ...s, id: String(id) }))),
  };
}

/** The last time each exercise was logged, before this day. */
export function lastSets(db: Db, names: string[], before: string) {
  const out = new Map<string, LastSet>();
  for (const name of new Set(names)) {
    const row = db.get<{ date: string; reps: number; weight_kg: number | null }>("SELECT date, reps, weight_kg FROM strength_set WHERE lower(exercise) = lower(?) AND date < ? ORDER BY date DESC, weight_kg DESC, id DESC LIMIT 1", name, before);
    if (row) out.set(name, { date: row.date, reps: row.reps, weightKg: row.weight_kg });
  }
  return out;
}
