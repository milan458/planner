export type Units = "km" | "mi";

const METRES = { km: 1000, mi: 1609.344 };

export const distance = (metres: number, units: Units, digits = 1) => (metres / METRES[units]).toFixed(digits);
/** Seconds per kilometre or per mile, as "5:10". */
export const pace = (metres: number, seconds: number, units: Units) => mmss(seconds / (metres / METRES[units]));
export const metresPer = (units: Units) => METRES[units];

export function mmss(seconds: number) {
  const s = Math.round(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rest = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${rest}` : `${m}:${rest}`;
}

/** 444 becomes "7h 24m", 27 becomes "27m". */
export function hm(minutes: number) {
  const m = Math.round(minutes);
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

export const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)));
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Pounds in a kilogram. Weights follow the distance setting: km with kg, miles with lb. */
export const LB = 2.20462;
export const weightUnit = (units: Units) => (units === "mi" ? "lb" : "kg");
export const weight = (kg: number, units: Units) => String(Math.round((units === "mi" ? kg * LB : kg) * 2) / 2);
