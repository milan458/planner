import { addDays, isDate, shortDate } from "@/lib/date";
import type { Db } from "@/lib/db/open";
import { LB, weight, weightUnit, type Units } from "@/lib/format";
import { writeSettings } from "@/lib/settings";

export type Weight = { date: string; kg: number };
export const readWeights = (db: Db, from: string, to: string): Weight[] => db.all<Weight>("SELECT date, weight_kg AS kg FROM body WHERE date BETWEEN ? AND ? ORDER BY date", from, to);

const number = (form: FormData, key: string) => (String(form.get(key) ?? "").trim() === "" ? NaN : Number(form.get(key)));

/** Returns a sentence when the form cannot be saved. */
export function saveWeight(db: Db, form: FormData, today: string, units: Units): string | null {
  const date = form.get("date");
  if (!isDate(date) || date > today || date < addDays(today, -3650)) return "Pick today or a day before it.";
  const kg = number(form, "weight") / (units === "mi" ? LB : 1);
  if (!(kg >= 25 && kg <= 350)) return `Weight should be a number of ${weightUnit(units)}.`;
  db.upsert("body", ["date"], { date, weight_kg: kg });
  return null;
}
export const removeWeight = (db: Db, date: string) => void db.run("DELETE FROM body WHERE date = ?", date);

export function saveHeight(db: Db, form: FormData, units: Units): string | null {
  const cm = units === "mi" ? (number(form, "feet") * 12 + (number(form, "inches") || 0)) * 2.54 : number(form, "height");
  if (!(cm >= 120 && cm <= 230)) return units === "mi" ? "Height should be in feet and inches." : "Height should be in centimetres, such as 175.";
  writeSettings(db, { heightCm: Math.round(cm * 10) / 10 });
  return null;
}
export const showHeight = (cm: number, units: Units) => (units === "mi" ? `${Math.floor(Math.round(cm / 2.54) / 12)} ft ${Math.round(cm / 2.54) % 12} in` : `${Math.round(cm)} cm`);

// The World Health Organization's bands for adults.
export const bands = [
  { name: "Underweight", from: 0, to: 18.5 },
  { name: "Healthy range", from: 18.5, to: 25 },
  { name: "Overweight", from: 25, to: 30 },
  { name: "Obesity", from: 30, to: Infinity },
] as const;
export const bmiOf = (kg: number, cm: number) => kg / (cm / 100) ** 2;
/** Judged as printed, so 24.96 shows as 25.0 and counts as 25. */
export const bandOf = (bmi: number) => bands.find((b) => Math.round(bmi * 10) / 10 < b.to)!;

export function bodyView(list: Weight[], heightCm: number | null, today: string, units: Units) {
  const latest = list.at(-1) ?? null;
  const say = (kg: number) => `${(units === "mi" ? kg * LB : kg).toFixed(1)} ${weightUnit(units)}`;
  const bmi = latest && heightCm ? bmiOf(latest.kg, heightCm) : null;
  // The reading closest to a month before the latest, and at least 3 weeks old.
  const month = latest && list.filter((w) => w.date <= addDays(latest.date, -21) && w.date >= addDays(latest.date, -45)).at(-1);
  const change = latest && month ? latest.kg - month.kg : null;
  const range = heightCm ? [18.5, 24.9].map((b) => weight(b * (heightCm / 100) ** 2, units)) : null;
  return {
    latest, bmi, band: bmi == null ? null : bandOf(bmi),
    weight: latest && say(latest.kg), range: range && `${range[0]} to ${range[1]} ${weightUnit(units)}`,
    change: change == null ? null : Math.abs(change) < 0.05 ? `Same as on ${shortDate(month!.date)}` : `${say(Math.abs(change))} ${change > 0 ? "up" : "down"} since ${shortDate(month!.date)}`,
    old: latest != null && latest.date < addDays(today, -30),
    say,
  };
}
