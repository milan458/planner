import type { Db } from "@/lib/db/open";
import { addDays, daysBetween, isDate, monthDay } from "@/lib/date";
import { clamp, type Units } from "@/lib/format";

export type Settings = {
  units: Units;
  sleepGoalMin: number;
  waterGoalMl: number;
  proteinGoalG: number;
  supplements: string[];
  /** The brand that wins when two report the same thing. Empty: the first one connected. */
  mainSource: string;
  /** Highest heart rate. Null: use the highest one seen in the last year's workouts. */
  maxHr: number | null;
  goalName: string;
  goalDate: string;
  planWeeks: number;
  heightCm: number | null;
};

export const defaults: Settings = {
  units: "km",
  sleepGoalMin: 480,
  waterGoalMl: 2400,
  proteinGoalG: 140,
  supplements: ["Vitamin D", "Magnesium", "Omega-3", "Creatine"],
  mainSource: "",
  maxHr: null,
  goalName: "",
  goalDate: "",
  planWeeks: 12,
  heightCm: null,
};

export function readSettings(db: Db): Settings {
  const row = db.get<{ value: string }>("SELECT value FROM setting WHERE key = 'settings'");
  return { ...defaults, ...(row ? (JSON.parse(row.value) as Partial<Settings>) : {}) };
}

export function writeSettings(db: Db, change: Partial<Settings>) {
  const value = JSON.stringify({ ...readSettings(db), ...change });
  db.upsert("setting", ["key"], { key: "settings", value });
}

/** Turns the settings form into safe values; anything unusable keeps its old value. */
export function parseSettings(form: FormData, old: Settings): Settings {
  const text = (key: string) => String(form.get(key) ?? "").trim();
  const number = (key: string, min: number, max: number, fallback: number) => {
    const n = Number(text(key));
    return text(key) && Number.isFinite(n) ? clamp(n, min, max) : fallback;
  };
  const supplements = [0, 1, 2, 3].map((i) => text(`supplement${i}`).slice(0, 24)).filter(Boolean);
  return {
    ...old,
    units: text("units") === "mi" ? "mi" : "km",
    sleepGoalMin: Math.round(number("sleepGoal", 4, 12, old.sleepGoalMin / 60) * 60),
    waterGoalMl: Math.round(number("waterGoal", 0.5, 8, old.waterGoalMl / 1000) * 1000),
    proteinGoalG: Math.round(number("proteinGoal", 10, 400, old.proteinGoalG)),
    supplements: supplements.length ? supplements : old.supplements,
    mainSource: text("mainSource"),
    maxHr: text("maxHr") ? Math.round(number("maxHr", 120, 230, old.maxHr ?? 190)) : null,
    goalName: text("goalName").slice(0, 40),
    goalDate: isDate(text("goalDate")) ? text("goalDate") : "",
    planWeeks: Math.round(number("planWeeks", 1, 52, old.planWeeks)),
  };
}

/** "Half marathon on March 21. Week 1 of 12." */
export function goalLine(s: Settings, today: string) {
  if (!s.goalName) return "Set a goal on the Sources screen.";
  if (!s.goalDate) return s.goalName;
  const left = daysBetween(today, s.goalDate);
  if (left < 0) return `${s.goalName} was on ${monthDay(s.goalDate)}.`;
  if (left === 0) return `${s.goalName} is today.`;
  const starts = addDays(s.goalDate, -s.planWeeks * 7);
  const week = s.planWeeks - Math.floor(left / 7);
  return `${s.goalName} on ${monthDay(s.goalDate)}. ${week < 1 ? `The plan starts ${monthDay(starts)}.` : `Week ${week} of ${s.planWeeks}.`}`;
}
